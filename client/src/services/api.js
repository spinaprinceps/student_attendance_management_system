import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  withCredentials: true,
});
export const getData = async (path, params) =>
  (await api.get(path, { params })).data.data;
export const writeData = async (method, path, data) =>
  (await api.request({ method, url: path, data })).data.data;
export async function downloadReport(path, params) {
  const response = await api.get(path, { params, responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    response.headers["content-disposition"]?.match(/filename="([^"]+)"/)?.[1] ||
    `attendance.${params.format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const errorMessage = (error) =>
  error?.response?.data?.message || error?.message || "Something went wrong";
