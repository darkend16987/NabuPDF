"""Đếm cấu kiện trên bản vẽ PDF (BI-151): sidecar chỉ TRẢ QUAN SÁT, không trả số đếm.

Mỗi hàm ở đây trả danh sách "thấy cái gì, ở đâu trên trang" (nhãn, hình khép kín). Gom mã, lọc theo vùng,
bỏ bớt, cộng tổng nằm ở MỘT chỗ duy nhất là desktop/renderer/takeoff-core.js — để con số trên màn hình và
con số trong file xuất ra không bao giờ do hai đoạn mã khác nhau tính.

Tọa độ trả ra luôn ở hệ trang ĐANG HIỂN THỊ (đã áp /Rotate), gốc trên-trái, đơn vị point.
"""
