import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as ssm from 'aws-cdk-lib/aws-ssm';

interface RdsStackProps extends cdk.StackProps {
  vpc: ec2.IVpc;
  privateSubnets: ec2.ISubnet[];
}

export class RdsStack extends cdk.Stack {
  public readonly rdsSecurityGroup: ec2.SecurityGroup;
  public readonly rdsEndpointHostname: string;

  constructor(scope: Construct, id: string, props: RdsStackProps) {
    super(scope, id, props);

    this.rdsSecurityGroup = new ec2.SecurityGroup(this, 'RdsSg', {
      vpc: props.vpc,
      description: 'SG for RDS PostgreSQL',
      allowAllOutbound: true,
    });

    const rdsInstance = new rds.DatabaseInstance(this, 'PostgresRds', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_15_10 }),
      vpc: props.vpc,
      vpcSubnets: { subnets: props.privateSubnets },
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
      allocatedStorage: 20,
      credentials: rds.Credentials.fromGeneratedSecret('postgres'),
      securityGroups: [this.rdsSecurityGroup],
      multiAz: false,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      deletionProtection: false,
      publiclyAccessible: false,
    });

    // RDSのエンドポイント（DNS名）
    this.rdsEndpointHostname = rdsInstance.instanceEndpoint.hostname;

    // SSMへ書き出し（EC2が取得して監視に利用）
    new ssm.StringParameter(this, 'RdsEndpointParam', {
      parameterName: '/app/rds/endpoint',
      stringValue: this.rdsEndpointHostname,
    });
  }
}
