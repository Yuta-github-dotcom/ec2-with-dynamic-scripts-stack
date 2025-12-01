#!/bin/bash
NAMESPACE="Custom/PortCheck"
METRIC_NAME="PortStatus"
HOST="<NLB_DNS_NAME>" # ここは固定文字列でも良いが、環境に応じて書き換えるなら sed 等で置換可能
PORT=443
timeout 5 bash -c "</dev/tcp/$HOST/$PORT" &>/dev/null
if [ $? -eq 0 ]; then STATUS=1; else STATUS=0; fi
aws cloudwatch put-metric-data --namespace "$NAMESPACE" --metric-name "$METRIC_NAME" --value "$STATUS" --dimensions Host=$HOST,Port=$PORT
echo "NLB 443 check: $STATUS"
