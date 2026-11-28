export const environment = {
  production: false,
  get apiUrl() {
    const host = window.location.hostname === 'localhost' ? '127.0.0.1' : window.location.hostname;
    return `http://${host}:8000/api`;
  },
};
