import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as path from 'path';
import * as fs from 'fs';

interface S3ScriptsStackProps extends cdk.StackProps {
  scriptsDirRelative: string; // e.g. '../scripts'
}

export class S3ScriptsStack extends cdk.Stack {
  public readonly bucket: s3.Bucket;
  public readonly scriptKeys: string[];

  constructor(scope: Construct, id: string, props: S3ScriptsStackProps) {
    super(scope, id, props);

    this.bucket = new s3.Bucket(this, 'ScriptsBucket', {
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
    });

    const scriptsDir = path.join(__dirname, props.scriptsDirRelative);
    const files = fs.readdirSync(scriptsDir).filter(f => f.endsWith('.sh'));
    this.scriptKeys = files.map(f => `scripts/${f}`);

    new s3deploy.BucketDeployment(this, 'DeployScripts', {
      sources: [s3deploy.Source.asset(scriptsDir)],
      destinationBucket: this.bucket,
      destinationKeyPrefix: 'scripts',
    });
  }
}
