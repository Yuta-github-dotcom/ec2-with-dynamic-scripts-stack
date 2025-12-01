#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { NetworkStack } from '../lib/network-stack';
import { RdsStack } from '../lib/rds-stack';
import { S3ScriptsStack } from '../lib/s3-scripts-stack';
import { Ec2Stack } from '../lib/ec2-stack';
import { NlbStack } from '../lib/nlb-stack';
import { MonitoringStack } from '../lib/monitoring-stack';

const app = new cdk.App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION,
};

const network = new NetworkStack(app, 'NetworkStack', { env });

const rds = new RdsStack(app, 'RdsStack', {
  env,
  vpc: network.vpc,
  privateSubnets: network.privateSubnets,
});

const s3Scripts = new S3ScriptsStack(app, 'S3ScriptsStack', {
  env,
  scriptsDirRelative: '../scripts',
});

const ec2 = new Ec2Stack(app, 'Ec2Stack', {
  env,
  vpc: network.vpc,
  privateSubnets: network.privateSubnets,
  rdsSecurityGroup: rds.rdsSecurityGroup,
  scriptsBucket: s3Scripts.bucket,
  scriptsKeys: s3Scripts.scriptKeys,
});

const nlb = new NlbStack(app, 'NlbStack', {
  env,
  vpc: network.vpc,
  publicSubnets: network.publicSubnets,
  ec2Instance: ec2.instance,
  ec2SecurityGroup: ec2.ec2SecurityGroup,
});

const monitoring = new MonitoringStack(app, 'MonitoringStack', {
  env,
  ec2Instance: ec2.instance,
  rdsEndpointHostname: rds.rdsEndpointHostname,
  nlbDnsName: nlb.nlb.loadBalancerDnsName,
});

// 明示的な依存関係（順序指定）
ec2.addDependency(network);
// ec2.addDependency(rds);
ec2.addDependency(s3Scripts);
nlb.addDependency(network);
nlb.addDependency(ec2);
monitoring.addDependency(ec2);
monitoring.addDependency(rds);
monitoring.addDependency(nlb);
