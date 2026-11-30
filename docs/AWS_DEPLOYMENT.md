# Triển khai AWS

## Môi trường đang chạy

Campus News chạy trên tài khoản AWS đuôi `6750` ở Ohio (`us-east-2`). [Mở website](https://d21ssbp4q0qlu9.cloudfront.net)

| Thành phần                | Kiểm tra ngày 30/11/2026                                                                                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CloudFront và ECS Fargate | Trang chủ và `/health` trả HTTP 200. Dịch vụ ECS `uth-campus-d0175078` đã ổn định.                                                                                                                                                     |
| ECR và mã nguồn           | ECS đang chạy image của commit `9c3af30`, triển khai qua [GitHub Actions](https://github.com/graperu/campus-news-and-announcements-website/actions/runs/46380736628).                                                                  |
| RDS PostgreSQL            | Đã đối chiếu 8 bảng sau khi nhập dữ liệu. API trả 30 tin. RDS ở mạng riêng và giữ bản sao lưu tự động 1 ngày.                                                                                                                          |
| Cognito                   | Campus News hiển thị biểu mẫu tiếng Việt. Đã kiểm tra trang đăng nhập, đăng ký và thông báo sai thông tin trên Chrome ở chiều rộng 1280 px và 390 px. Chưa kiểm thử nhận mã trong hộp thư thật hoặc đăng nhập bằng tài khoản biên tập. |

Terraform state của tài khoản `6750` nằm cục bộ trong `storage/tmp/aws-6750/`. Dùng đúng state này và xác minh số tài khoản bằng STS trước khi thay đổi hạ tầng. State chứa thông tin nhạy cảm và phải được giữ ngoài Git.

## Điều kiện

- AWS account và phương thức đăng nhập hợp lệ do chủ tài khoản tự thiết lập.
- Quyền tạo VPC, CloudFront VPC origin, ECS/Fargate, ECR, RDS PostgreSQL, S3, Cognito, Secrets Manager, IAM/OIDC, SNS, CloudWatch và Budgets.
- AWS CLI, Terraform >= 1.9, Docker hoặc CI runner có Docker.
- Môi trường đang chạy dùng Ohio (`us-east-2`). CloudFront alarm ở `us-east-1`.
- Kiểm tra quota SG (CloudFront prefix list có trọng số), Fargate task, RDS, VPC origin và hỗ trợ dịch vụ trong tài khoản học tập.

AWS CLI v2 hỗ trợ đăng nhập bằng trình duyệt và phiên truy cập tạm thời:

```powershell
aws login --profile uth-campus-other --region us-east-2
$env:AWS_PROFILE='uth-campus-other'
aws sts get-caller-identity
```

Chủ tài khoản tự xác nhận đăng nhập trong trình duyệt. Không gửi mật khẩu, OTP hoặc access key vào chat. Xem [hướng dẫn đăng nhập CLI của AWS](https://docs.aws.amazon.com/signin/latest/userguide/command-line-sign-in.html). Kiểm tra plan/credit của tài khoản trước khi apply; không tự nâng cấp sang Paid plan. Budget là cảnh báo, không phải giới hạn chi tiêu cứng.

Nếu cần mở trình duyệt thủ công, thêm `--remote` vào lệnh đăng nhập. Mở URL trong terminal và dán mã xác nhận vào chính terminal đó. Sau đăng nhập, dùng STS để xác nhận số tài khoản kết thúc bằng `6750`.

Không cần mua domain: người dùng truy cập domain HTTPS do CloudFront cấp. ALB là internal trong private subnets qua CloudFront VPC origin.

## Bootstrap hạ tầng

1. `aws sts get-caller-identity` để kiểm tra đúng account.
2. Sao chép `infra/aws/terraform.tfvars.example` thành `terraform.tfvars` và điền email cảnh báo thật, image tag sẽ dùng. File này bị Git ignore.
3. Chọn backend Terraform có mã hóa và locking cho làm việc nhóm. State chứa secret và không được commit. Cấu hình mặc định dùng state local để chưa đòi sẵn bucket backend.
4. Chạy `terraform -chdir=infra/aws init`, `terraform -chdir=infra/aws validate` và `terraform -chdir=infra/aws plan`.
5. Lập plan rồi bootstrap riêng ECR và quyền đẩy image bằng `terraform -chdir=infra/aws apply -target=aws_ecr_repository.app -target=aws_iam_role_policy.image_publish`. Bước này tạo cả GitHub OIDC role nhưng chưa cần ECS/RDS. Đây là bước có chủ đích để tạo nơi nhận image trước khi ECS khởi động, không dùng target làm quy trình cập nhật thông thường.
6. Lấy repository URL và deploy role ARN từ output. Đặt ba GitHub repository variables `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `ECR_REPOSITORY`. Chạy thủ công workflow **Build initial AWS image** (`build-aws-image.yml`) trên `main`; workflow kiểm thử, build Docker và đẩy image với tag bằng commit SHA. Cách này không yêu cầu Docker trên máy Windows. Nếu đã có Docker, có thể build/push cục bộ thay cho workflow.
7. Đặt `image_tag` bằng đúng SHA đã build thành công. Chạy full `terraform plan`, rà soát chi phí và các thay đổi; sau đó full `terraform apply`.

CloudFront VPC origin có thể mất nhiều phút để chuyển trạng thái deployed. Chờ ECS healthy, kiểm tra `/health`, đăng nhập và public API qua URL CloudFront.

## Dữ liệu và tài khoản thật

- Chạy một ECS task từ task definition ứng dụng, cùng security group/subnet, override command thành `node scripts/data/restore-source.mjs`. Task nhận DATABASE_URL từ Secrets Manager; không cần đưa DB ra Internet để seed.
- Snapshot chứa 30 tin có tóm tắt đã đối chiếu nguồn, 20 liên kết PDF gốc và 5 chuyên mục. Không chứa người dùng hay mật khẩu.
- Tạo người dùng quản trị đầu tiên trong Cognito bằng email chủ dự án, thêm vào group `editor`; chủ tài khoản tự đặt mật khẩu qua luồng Cognito. Không sao chép mật khẩu local lên AWS.
- Biểu mẫu đăng nhập, đăng ký, xác minh email và đặt lại mật khẩu nằm trong Campus News. Máy chủ gọi Cognito qua `/api/auth/cognito`, còn email chứa mã xác minh dùng mẫu tiếng Việt của user pool. Tài khoản tự đăng ký có quyền người đọc. Quyền tác giả và biên tập viên được cấp riêng qua nhóm Cognito.
- Trang Cognito Managed Login v2 vẫn dùng `infra/aws/cognito-managed-login.json` và `frontend/assets/uth-logo.png` cho các luồng được Cognito lưu trữ.
- Sau đó editor có thể mời tác giả/người đọc qua mục Quản lý. Cognito gửi email mời; task role chỉ được tạo user và thêm group trong user pool của dự án.
- Xác nhận email đăng ký SNS để nhận alert.

## CI/CD qua GitHub OIDC

Nếu AWS account đã có GitHub OIDC provider, truyền ARN vào `github_oidc_provider_arn` để tái sử dụng.

Thiết lập GitHub repository variables từ Terraform outputs:

| Variable              | Giá trị           |
| --------------------- | ----------------- |
| `AWS_REGION`          | Region triển khai |
| `AWS_DEPLOY_ROLE_ARN` | `deploy_role_arn` |
| `ECR_REPOSITORY`      | `ecr_repository`  |
| `ECS_CLUSTER`         | `cluster`         |
| `ECS_SERVICE`         | `service`         |
| `ECS_TASK_FAMILY`     | `task_family`     |

Trust policy chỉ nhận OIDC của repo dự án trên nhánh `main`. Không lưu access key dài hạn trong GitHub. CI kiểm thử SQLite, PostgreSQL, browser workflow, Terraform validate và build container. Deployment chạy thủ công; rollback bằng image tag cũ.

## Hoàn tất nghiệm thu

Thực hiện toàn bộ checklist trong `docs/ACCEPTANCE.md`, lưu URL ứng dụng, tài khoản thực tế, run URL CI/CD, sơ đồ triển khai có định danh tài nguyên, bằng chứng đo cache/freshness, alert và failure/recovery. Cập nhật báo cáo chi phí bằng bảng giá/workload lúc triển khai.

Khi cập nhật hạ tầng sau một lần deploy qua GitHub, đồng bộ `image_tag` với image đang sử dụng trước khi apply để tránh Terraform đưa service về image bootstrap cũ.
