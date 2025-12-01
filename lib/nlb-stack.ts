import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as elbv2Targets from 'aws-cdk-lib/aws-elasticloadbalancingv2-targets';
import * as ssm from 'aws-cdk-lib/aws-ssm';

interface NlbStackProps extends cdk.StackProps {
  vpc: ec2.IVpc;
  publicSubnets: ec2.ISubnet[];
  ec2Instance: ec2.Instance;
  ec2SecurityGroup: ec2.SecurityGroup;
}

export class NlbStack extends cdk.Stack {
  public readonly nlb: elbv2.NetworkLoadBalancer;

  constructor(scope: Construct, id: string, props: NlbStackProps) {
    super(scope, id, props);

    // NLB → EC2: TCP 443許可（簡易化のためVPC CIDRから許可）
    props.ec2SecurityGroup.addIngressRule(
      ec2.Peer.ipv4(props.vpc.vpcCidrBlock),
      ec2.Port.tcp(443),
      'Allow 443 from NLB'
    );

    this.nlb = new elbv2.NetworkLoadBalancer(this, 'AppNlb', {
      vpc: props.vpc,
      internetFacing: true,
      vpcSubnets: { subnets: props.publicSubnets },
      crossZoneEnabled: true,
    });

    const targetGroup = new elbv2.NetworkTargetGroup(this, 'AppTg', {
      vpc: props.vpc,
      port: 443,
      protocol: elbv2.Protocol.TCP,
      targets: [new elbv2Targets.InstanceTarget(props.ec2Instance)],
      healthCheck: {
        protocol: elbv2.Protocol.TCP,
        port: '443',
        healthyThresholdCount: 3,
        unhealthyThresholdCount: 3,
      },
    });

    this.nlb.addListener('Tcp443Listener', {
      port: 443,
      protocol: elbv2.Protocol.TCP,
      defaultTargetGroups: [targetGroup],
    });

    // NLBのDNS名をSSMへ書き出し
    new ssm.StringParameter(this, 'NlbDnsParam', {
      parameterName: '/app/nlb/dns',
      stringValue: this.nlb.loadBalancerDnsName,
    });
  }
}
