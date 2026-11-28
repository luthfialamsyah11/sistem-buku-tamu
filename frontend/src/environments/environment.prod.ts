export const environment = {
  production: true,
  get apiUrl() {
    const { protocol, hostname, port, origin } = window.location;
    const isLocal =
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname) ||
      port === '8100' ||
      port === '4200';

    if (isLocal) {
      const resolvedHost = hostname === 'localhost' ? '127.0.0.1' : hostname;
      return `${protocol}//${resolvedHost}:8000/api`;
    }

    return `${origin}/api`;
  },
};
