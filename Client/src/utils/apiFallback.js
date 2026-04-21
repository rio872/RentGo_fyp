import api from "./api";

const isSuccessfulResponse = (response) => {
  const data = response?.data;

  if (data?.success === false) return false;
  if (data?.error) return false;
  if (String(data?.flag || "").trim() === "0") return false;

  return true;
};

export const tryApiRequests = async (requests = [], options = {}) => {
  const {
    validateResponse = isSuccessfulResponse,
    onError,
  } = options;
  let lastError = null;

  for (const request of requests) {
    try {
      const response = await api({
        method: request.method || "get",
        url: request.url,
        data: request.data,
        params: request.params,
        headers: request.headers,
      });

      if (!validateResponse(response)) {
        const responseError = new Error(
          response?.data?.message || "Request failed.",
        );
        responseError.response = response;
        throw responseError;
      }

      return response;
    } catch (error) {
      lastError = error;
      onError?.(error, request);
    }
  }

  throw lastError || new Error("Unable to complete request.");
};
