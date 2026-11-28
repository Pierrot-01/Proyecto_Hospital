/* global window, SwaggerUIBundle, SwaggerUIStandalonePreset */
window.onload = function () {
  window.ui = SwaggerUIBundle({
    urls: [
      { url: '/openapi/auth.yaml', name: '01 · Identidad y acceso' },
      { url: '/openapi/appointments.yaml', name: '02 · Citas y programación' },
      { url: '/openapi/diagnostics.yaml', name: '03 · Diagnósticos y entrega' },
    ],
    dom_id: '#swagger-ui',
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: 'StandaloneLayout',
    validatorUrl: null,
    supportedSubmitMethods: [],
    persistAuthorization: false,
    filter: true,
    displayOperationId: true,
    docExpansion: 'list',
  });
};
