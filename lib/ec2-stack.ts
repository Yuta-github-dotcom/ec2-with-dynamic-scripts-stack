import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';

interface Ec2StackProps extends cdk.StackProps {
  vpc: ec2.IVpc;
  privateSubnets: ec2.ISubnet[];
  rdsSecurityGroup: ec2.SecurityGroup;
  scriptsBucket: s3.IBucket;
  scriptsKeys: string[];
}

export class Ec2Stack extends cdk.Stack {
  public readonly instance: ec2.Instance;
  public readonly ec2SecurityGroup: ec2.SecurityGroup;

  constructor(scope: Construct, id: string, props: Ec2StackProps) {
    super(scope, id, props);

    this.ec2SecurityGroup = new ec2.SecurityGroup(this, 'Ec2Sg', {
      vpc: props.vpc,
      allowAllOutbound: true,
      description: 'SG for EC2 in private subnets',
    });

    // EC2 → RDS: 5432許可（EC2 SGからRDS SGへのインバウンド許可）
    props.rdsSecurityGroup.addIngressRule(this.ec2SecurityGroup, ec2.Port.tcp(5432), 'Allow EC2 to RDS 5432');

    const role = new iam.Role(this, 'Ec2Role', {
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
      description: 'Role for EC2 to send CloudWatch metrics and read S3/SSM',
    });
    role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('CloudWatchAgentServerPolicy'));
    role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonS3ReadOnlyAccess'));
    role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMReadOnlyAccess'));

    const userData = ec2.UserData.forLinux();
    userData.addCommands('yum install -y awscli jq', 'mkdir -p /opt/monitor /opt/scripts');

    // RDS監視スクリプト（SSMからエンドポイント取得）
    userData.addCommands(
      'cat << \'EOF\' > /opt/monitor/rds_port_check.sh',
      '#!/bin/bash',
      'NAMESPACE="Custom/PortCheck"',
      'METRIC_NAME="PortStatus"',
      'RDS_HOST=$(aws ssm get-parameter --name /app/rds/endpoint --query "Parameter.Value" --output text)',
      'PORT=5432',
      'timeout 5 bash -c "</dev/tcp/$RDS_HOST/$PORT" &>/dev/null',
      'if [ $? -eq 0 ]; then STATUS=1; else STATUS=0; fi',
      'aws cloudwatch put-metric-data --namespace "$NAMESPACE" --metric-name "$METRIC_NAME" --value "$STATUS" --dimensions Host=$RDS_HOST,Port=$PORT',
      'echo "RDS 5432 check: $STATUS"',
      'EOF',
      'chmod +x /opt/monitor/rds_port_check.sh',
      '(crontab -l 2>/dev/null; echo "*/5 * * * * /opt/monitor/rds_port_check.sh") | crontab -'
    );

    // NLB監視スクリプト（SSMからDNS取得）
    userData.addCommands(
      'cat << \'EOF\' > /opt/monitor/nlb_port_check.sh',
      '#!/bin/bash',
      'NAMESPACE="Custom/PortCheck"',
      'METRIC_NAME="PortStatus"',
      'NLB_HOST=$(aws ssm get-parameter --name /app/nlb/dns --query "Parameter.Value" --output text)',
      'PORT=443',
      'timeout 5 bash -c "</dev/tcp/$NLB_HOST/$PORT" &>/dev/null',
      'if [ $? -eq 0 ]; then STATUS=1; else STATUS=0; fi',
      'aws cloudwatch put-metric-data --namespace "$NAMESPACE" --metric-name "$METRIC_NAME" --value "$STATUS" --dimensions Host=$NLB_HOST,Port=$PORT',
      'echo "NLB 443 check: $STATUS"',
      'EOF',
      'chmod +x /opt/monitor/nlb_port_check.sh',
      '(crontab -l 2>/dev/null; echo "*/5 * * * * /opt/monitor/nlb_port_check.sh") | crontab -'
    );

    // S3から「RDS/NLB以外」のスクリプトを動的ダウンロードしてcron登録
    props.scriptsKeys.forEach((key, idx) => {
      const localPath = `/opt/scripts/${key.split('/').pop()}`;
      const interval = (idx + 1) * 5; // 例: 5,10,15...
      userData.addCommands(
        `aws s3 cp s3://${props.scriptsBucket.bucketName}/${key} ${localPath}`,
        `chmod +x ${localPath}`,
        `(crontab -l 2>/dev/null; echo "*/${interval} * * * * ${localPath}") | crontab -`
      );
    });

    this.instance = new ec2.Instance(this, 'AppEc2', {
      vpc: props.vpc,
      vpcSubnets: { subnets: props.privateSubnets },
      instanceType: new ec2.InstanceType('t3.micro'),
      machineImage: ec2.MachineImage.latestAmazonLinux2023(),
      securityGroup: this.ec2SecurityGroup,
      role,
      userData,
      detailedMonitoring: true,
    });
  }
}
