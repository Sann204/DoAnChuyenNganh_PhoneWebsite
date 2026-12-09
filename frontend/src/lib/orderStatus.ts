export const orderStatusLabels: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  CONFIRMED: "Đã xác nhận",
  SHIPPING: "Đang giao",
  COMPLETED: "Hoàn tất",
  RETURNED: "Đã trả hàng, hoàn tiền",
  CANCELLED: "Đã hủy",
};

export const cancellationLabels: Record<string, string> = {
  REQUESTED: "Chờ duyệt hủy",
  APPROVED: "Yêu cầu hủy đã được duyệt",
  REJECTED: "Yêu cầu hủy đã bị từ chối",
};
