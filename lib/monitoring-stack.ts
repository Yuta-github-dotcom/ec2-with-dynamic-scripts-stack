import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subs from 'aws-cdk-lib/aws-sns-subscriptions';
import * as ec2 from 'aws-cdk-lib/aws-ec2';

interface MonitoringStackProps extends cdk.StackProps {
  ec2Instance: ec2.Instance;
  rdsEndpointHostname: string;
  nlbDnsName: string;
}

export class MonitoringStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: MonitoringStackProps) {
    super(scope, id, props);

    const topic = new sns.Topic(this, 'AlertTopic', {
      displayName: 'CloudWatch Alerts',
    });
    // 受信先は適宜変更
    topic.addSubscription(new subs.EmailSubscription('you@example.com'));

    // RDS 5432 のカスタムメトリクスアラーム
    const rdsMetric = new cloudwatch.Metric({
      namespace: 'Custom/PortCheck',
      metricName: 'PortStatus',
      dimensionsMap: { Host: props.rdsEndpointHostname, Port: '5432' },
      statistic: 'Average',
      period: cdk.Duration.minutes(5),
    });
    new cloudwatch.Alarm(this, 'RdsPortAlarm', {
      metric: rdsMetric,
      threshold: 0.5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
      alarmDescription: 'RDS 5432 connectivity degraded',
    }).addAlarmAction({
      bind: () => ({ alarmActionArn: topic.topicArn }),
    });

    // NLB 443 のカスタムメトリクスアラーム
    const nlbMetric = new cloudwatch.Metric({
      namespace: 'Custom/PortCheck',
      metricName: 'PortStatus',
      dimensionsMap: { Host: props.nlbDnsName, Port: '443' },
      statistic: 'Average',
      period: cdk.Duration.minutes(5),
    });
    new cloudwatch.Alarm(this, 'Nlb443Alarm', {
      metric: nlbMetric,
      threshold: 0.5,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.LESS_THAN_THRESHOLD,
      alarmDescription: 'NLB 443 connectivity degraded',
    }).addAlarmAction({
      bind: () => ({ alarmActionArn: topic.topicArn }),
    });

    // EC2 CPU アラーム（参考）
    const cpuMetric = new cloudwatch.Metric({
      namespace: 'AWS/EC2',
      metricName: 'CPUUtilization',
      dimensionsMap: { InstanceId: props.ec2Instance.instanceId },
      statistic: 'Average',
      period: cdk.Duration.minutes(5),
    });
    new cloudwatch.Alarm(this, 'Ec2CpuHigh', {
      metric: cpuMetric,
      threshold: 80,
      evaluationPeriods: 3,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: 'EC2 CPUUtilization high',
    }).addAlarmAction({
      bind: () => ({ alarmActionArn: topic.topicArn }),
    });
  }
}
