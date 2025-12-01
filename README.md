markdown
# AWS CDK Project: NLB + RDS + EC2 + Monitoring

## 機能概要
このプロジェクトは **AWS CDK v2 (TypeScript)** を用いて、以下の構成を自動的にデプロイします。

- **VPC** (Public/Private Subnet)
- **RDS (PostgreSQL)**: Private Subnetに配置、エンドポイントをSSM Parameter Storeに保存
- **EC2**: Private Subnetに配置、UserDataで監視スクリプトを実行
- **NLB**: Public Subnetに配置、EC2へのTCP 443転送、DNS名をSSMに保存
- **S3**: VSCodeプロジェクトの `scripts/` ディレクトリをアップロード
- **CloudWatch**: カスタムメトリクス + アラーム
- **SNS**: アラート通知

---

## アーキテクチャ

<img src="./image/Copilot_20251201_174901.png">

---


## 各種機能説明

- **NetworkStack**  
  VPCを作成し、Public/Private Subnetを構成。

- **RdsStack**  
  RDS PostgreSQLインスタンスを作成し、エンドポイントをSSM Parameter Storeに保存。

- **S3ScriptsStack**  
  VSCodeプロジェクトの `scripts/` ディレクトリをS3にデプロイ。

- **Ec2Stack**  
  Private SubnetにEC2を作成。UserDataで以下を実施:
  - RDS監視スクリプトをSSMからエンドポイント取得して生成
  - NLB監視スクリプトをSSMからDNS取得して生成
  - S3からその他スクリプトをダウンロードし、cron登録

- **NlbStack**  
  NLBを作成し、EC2をターゲットにTCP 443で転送。DNS名をSSMに保存。

- **MonitoringStack**  
  CloudWatchメトリクスとアラームを作成し、SNS Topicへ通知。

---

## ディレクトリ構造

![alt text](image.png)

---

## デプロイ方法

1. **初回のみブートストラップ**
   ```bash
   cdk bootstrap --profile <your profile name>
   ```

2. **全スタックを一括デプロイ**
   ```bash
   cdk deploy --profile <your profile name> --all
   ```
---

CDKコードの仕様
言語: TypeScript (CDK v2)

**依存関係**:

- **aws-cdk-lib**

- **constructs**

- **スタック間依存関係:**

- **NetworkStack → RdsStack, Ec2Stack, NlbStack**

- **RdsStack → SSMにエンドポイント保存**

- **NlbStack → SSMにDNS保存**

- **Ec2Stack → SSMからRDS/NLB情報取得**

- **MonitoringStack → CloudWatchアラーム作成**

- **IAMロール: EC2にCloudWatch/S3/SSM読み取り権限を付与**

- **セキュリティグループ:**
  - EC2 → RDS 5432許可
  - NLB → EC2 443許可

- **注意事項**
SNS購読メールアドレスは monitoring-stack.ts 内で変更してください。

セキュリティグループのCIDRは必要に応じて厳密に制御してください。

本番環境ではRDSの削除保護やバックアップ設定を有効化してください。

---

📌 上記の内容を `README.md` として保存すれば、GitHubで正しく表示され、ダウンロード可能なテキストファイルとして利用できます。
