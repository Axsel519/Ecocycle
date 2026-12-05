import API from "./api";

const saveAuthSession = (data) => {
  if (data?.token) {
    localStorage.setItem("authToken", data.token);
  }
  if (data?.user) {
    localStorage.setItem("user", JSON.stringify(data.user));
  }
  window.dispatchEvent(new Event("userUpdated"));
};

export const loginUser = async (credentials) => {
  const { data } = await API.post("/auth/login", credentials);
  saveAuthSession(data);
  return data;
};

export const registerUser = async (userData) => {
  const { data } = await API.post("/auth/register", userData);
  saveAuthSession(data);
  return data;
};

export const getCurrentUser = async () => {
  const { data } = await API.get("/auth/me");
  if (data) {
    localStorage.setItem("user", JSON.stringify(data));
    window.dispatchEvent(new Event("userUpdated"));
  }
  return data;
};

export const logoutUser = () => {
  localStorage.removeItem("authToken");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("userUpdated"));
};
