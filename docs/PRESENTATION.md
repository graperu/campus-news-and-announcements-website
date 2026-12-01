# Nội dung thuyết trình UTH Campus

Bản chính dùng để demo tại [UTH Campus](https://dqai1tudkpuli.cloudfront.net) trên AWS Sydney (`ap-southeast-2`), tài khoản đuôi `2656`. CloudFront chuyển tiếp yêu cầu đến ALB và ECS Fargate. RDS PostgreSQL lưu dữ liệu bài viết, Cognito xác thực ba vai trò và ứng dụng dùng S3 riêng tư cho ảnh tải lên. Xem [triển khai AWS](AWS_DEPLOYMENT.md).

## Luồng demo

1. Author tạo bản nháp và gửi duyệt.
2. Editor duyệt và xuất bản.
3. Reader mở bài công khai. API xuất bản trả `403` khi gọi bằng tài khoản Reader.

Ba vai trò đã đăng nhập thành công trên AWS. Luồng tải ảnh, duyệt và xuất bản từ đầu đến cuối đã có kiểm thử local và cần chạy lại trên AWS để nghiệm thu.

## Kết quả đo lịch sử trên bản Ohio ngày 30/11/2026

Một bài viết được làm nóng cache trước khi đo. Pha dùng cache gồm 200 yêu cầu cùng cache key. Pha baseline gồm 200 yêu cầu với query riêng.

| Pha đo | Cache hit | p95 | Tỷ lệ lỗi |
| --- | ---: | ---: | ---: |
| Có cache | 200/200 (100%) | 34,6 ms | 0% |
| Baseline | 0/200 (0%) | 258,3 ms | 0% |

Các phản hồi có cache lặp lại một request ID từ origin. Pha baseline ghi nhận 200 request ID riêng trong đối chiếu ECS. Chỉ số áp dụng cho bản Ohio trong phép đo đó. Cần đo riêng nếu trình bày hiệu năng của bản Sydney. Độ mới nội dung **≤60 giây** là tiêu chí nghiệm thu còn cần đo trên AWS. Xem [ma trận nghiệm thu và vị trí bằng chứng](ACCEPTANCE.md).

## Giám sát, triển khai và chi phí

- Bản Sydney có CloudWatch dashboard. Cảnh báo CloudFront qua email được để lại. Cần diễn tập lỗi origin và khôi phục.
- Terraform định nghĩa hạ tầng. GitHub Actions build image vào ECR, Terraform cập nhật ECS và ECS có bật deployment circuit breaker. Cần bằng chứng diễn tập rollback trên AWS. Xem [workflow triển khai](../.github/workflows/deploy.yml).
- Dự toán Sydney cần cập nhật theo cấu hình đang chạy. [Tài liệu chi phí](COST.md) ghi giả định tham khảo cho Singapore.
