// The one environment file. The web client calls the API on its own origin in
// every build; in development the server's proxy forwards /api to the API.
export const environment = {
  apiBaseUrl: '/api/v1',
};
