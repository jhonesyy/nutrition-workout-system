document.addEventListener('DOMContentLoaded', () => {
  const BACKEND_URL =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
      ? 'http://localhost:5000'
      : 'https://nutrition-workout-system.onrender.com';

  const VALID_PROVIDERS = ['custom', 'groq', 'cloudflare'];

  const providerNames = {
    custom: 'Custom Trained AI',
    groq: 'Groq',
    cloudflare: 'Cloudflare Workers AI'
  };

  const token =
    localStorage.getItem('token') ||
    sessionStorage.getItem('token');

  const metricsGrid = document.getElementById('metrics-grid');
  const configForm = document.getElementById('ai-config-form');
  const messageElement = document.getElementById('config-message');
  const saveButton = document.getElementById('save-config-btn');

  if (!token) {
    alert('Please log in as an admin to access this page.');
    window.location.href = 'index.html';
    return;
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  function showMetricsMessage(message, className = 'loading-state') {
    metricsGrid.replaceChildren();

    const element = document.createElement('p');
    element.className = className;
    element.textContent = message;

    metricsGrid.appendChild(element);
  }

  function createMetricElement(className, text) {
    const element = document.createElement('div');
    element.className = className;
    element.textContent = text;
    return element;
  }

  function renderMetrics(metrics) {
    metricsGrid.replaceChildren();

    if (!Array.isArray(metrics)) {
      showMetricsMessage(
        'Invalid metrics response from the server.',
        'error-state'
      );
      return;
    }

    // Hide historical providers that are no longer supported.
    const supportedMetrics = metrics.filter(metric =>
      VALID_PROVIDERS.includes(
        String(metric.provider || '').toLowerCase()
      )
    );

    if (supportedMetrics.length === 0) {
      showMetricsMessage(
        'No usage metrics available for the supported providers.',
        'empty-state'
      );
      return;
    }

    supportedMetrics.forEach(metric => {
      const provider = String(metric.provider).toLowerCase();

      const card = document.createElement('article');
      card.className = 'metric-card';

      const heading = document.createElement('h3');
      heading.textContent = providerNames[provider];

      const main = document.createElement('div');
      main.className = 'metric-main';

      const requestCount = Number(metric.request_count) || 0;

      main.appendChild(
        createMetricElement('metric-stat', requestCount.toLocaleString())
      );

      main.appendChild(
        createMetricElement('metric-label', 'Total Requests')
      );

      const details = document.createElement('div');
      details.className = 'metric-details';

      const errorColumn = document.createElement('div');

      const errorRate = createMetricElement(
        'metric-detail-value',
        `${metric.error_rate ?? '0%'}`
      );

      if (Number(metric.error_count) > 0) {
        errorRate.classList.add('error-value');
      }

      errorColumn.appendChild(errorRate);
      errorColumn.appendChild(
        createMetricElement('metric-detail-label', 'Error Rate')
      );

      const speedColumn = document.createElement('div');

      speedColumn.appendChild(
        createMetricElement(
          'metric-detail-value',
          `${Number(metric.avg_response_time_ms || 0).toLocaleString()} ms`
        )
      );

      speedColumn.appendChild(
        createMetricElement('metric-detail-label', 'Average Response')
      );

      details.appendChild(errorColumn);
      details.appendChild(speedColumn);

      card.appendChild(heading);
      card.appendChild(main);
      card.appendChild(details);

      metricsGrid.appendChild(card);
    });
  }

  async function loadConfig() {
    saveButton.disabled = true;

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/ai/admin/config`,
        { headers }
      );

      const data = await response.json();

      if (!response.ok || !data.success || !data.data) {
        throw new Error(data.message || 'Failed to load AI configuration.');
      }

      const config = data.data;
      const defaultProvider = String(
        config.default_provider || ''
      ).toLowerCase();

      const enabledProviders = Array.isArray(config.enabled_providers)
        ? config.enabled_providers.map(provider =>
            String(provider).toLowerCase()
          )
        : [];

      if (
        !VALID_PROVIDERS.includes(defaultProvider) ||
        enabledProviders.length === 0 ||
        !enabledProviders.includes(defaultProvider) ||
        enabledProviders.some(provider =>
          !VALID_PROVIDERS.includes(provider)
        )
      ) {
        throw new Error('The saved AI configuration is invalid.');
      }

      document.getElementById('default-provider').value = defaultProvider;

      document.querySelectorAll(
        'input[name="enabled_providers"]'
      ).forEach(checkbox => {
        checkbox.checked = enabledProviders.includes(checkbox.value);
      });

      saveButton.disabled = false;
    } catch (error) {
      console.error('Error loading AI configuration:', error);

      messageElement.className = 'message error';
      messageElement.textContent =
        `Unable to load saved AI configuration: ${error.message}`;
      messageElement.style.display = 'block';
    }
  }
  async function loadMetrics() {
    showMetricsMessage('Loading provider metrics...');

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/ai/admin/metrics`,
        { headers }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to load provider metrics.');
      }

      renderMetrics(data.data);
    } catch (error) {
      console.error('Error fetching AI metrics:', error);

      showMetricsMessage(
        error.message || 'Unable to connect to the backend.',
        'error-state'
      );
    }
  }

  configForm.addEventListener('submit', async event => {
    event.preventDefault();

    messageElement.className = 'message';
    messageElement.textContent = 'Saving configuration...';
    messageElement.style.display = 'block';

    const defaultProvider =
      document.getElementById('default-provider').value;

    const enabledProviders = Array.from(
      document.querySelectorAll(
        'input[name="enabled_providers"]:checked'
      )
    ).map(checkbox => checkbox.value);

    if (!VALID_PROVIDERS.includes(defaultProvider)) {
      messageElement.textContent = 'Invalid default provider.';
      messageElement.classList.add('error');
      return;
    }

    if (enabledProviders.length === 0) {
      messageElement.textContent =
        'Enable at least one AI provider.';
      messageElement.classList.add('error');
      return;
    }

    if (!enabledProviders.includes(defaultProvider)) {
      messageElement.textContent =
        'Your default provider must also be enabled.';
      messageElement.classList.add('error');
      return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'Saving...';

    try {
      const response = await fetch(
        `${BACKEND_URL}/api/ai/admin/config`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            default_provider: defaultProvider,
            enabled_providers: enabledProviders
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Failed to save configuration.');
      }

      messageElement.textContent =
        'Configuration saved successfully!';

      messageElement.classList.add('success');
    } catch (error) {
      console.error('Error saving AI configuration:', error);

      messageElement.textContent = `Error: ${error.message}`;
      messageElement.classList.add('error');
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = 'Save Configuration';
    }
  });

  loadConfig();
  loadMetrics();
});