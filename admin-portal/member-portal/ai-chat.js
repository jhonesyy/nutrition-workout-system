/**
 * NutriFit AI Chat
 * Coach Mode and restricted System Mode.
 */
class AIChatAssistant {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    if (!this.container) return;

    this.conversationId = null;
    this.systemConversationId = null;
    this.mode = 'coach';
    this.systemImage = 'images/nutrifit-system-mode.webp';

    this.messagesContainer = this.container.querySelector('.ai-chat-messages');
    this.input = this.container.querySelector('.ai-chat-input');
    this.sendBtn = this.container.querySelector('.ai-chat-send-btn');
    this.typingIndicator = this.container.querySelector('.ai-typing-indicator');
    this.errorMsg = this.container.querySelector('.ai-error-message');
    this.providerSelect = this.container.querySelector('.ai-provider-select');
    this.headerTitle = this.container.querySelector('.ai-chat-header span');

    this.coachProvider = this.providerSelect
      ? this.providerSelect.value
      : 'auto';

    this.createModeButton();
    this.bindEvents();
  }

  createModeButton() {
    const header = this.container.querySelector('.ai-chat-header');
    if (!header) return;

    this.returnBtn = document.createElement('button');
    this.returnBtn.type = 'button';
    this.returnBtn.className = 'system-mode-return';
    this.returnBtn.textContent = 'Return to Coach Mode';
    this.returnBtn.hidden = true;
    this.returnBtn.addEventListener('click', () => this.returnToCoachMode());

    const clearBtn = header.querySelector('#btnClearChat');
    if (clearBtn) {
      header.insertBefore(this.returnBtn, clearBtn);
    } else {
      header.appendChild(this.returnBtn);
    }
  }

  bindEvents() {
    this.sendBtn.addEventListener('click', () => this.sendMessage());

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  showError(message) {
    if (!this.errorMsg) return;
    this.errorMsg.textContent = message;
    this.errorMsg.style.display = 'block';
  }

  clearMessages() {
    this.messagesContainer.replaceChildren();
  }

  appendMessage(role, text, provider = null, responseTimeMs = null) {
    const div = document.createElement('div');
    div.className = `ai-message ${role}`;

    let badge = '';

    if (role === 'assistant' && provider) {
      const providerNames = {
        custom: 'Custom AI',
        groq: 'Groq',
        cloudflare: 'Cloudflare Workers AI',
        auto: 'Auto'
      };

      const timeStr = responseTimeMs ? ` \u2022 ${responseTimeMs}ms` : '';

      badge = `<div class="ai-badge">${providerNames[provider] || this.escapeHtml(provider)}${timeStr}</div>`;
    }

    let body;
    if (window.NutriFitMarkdown) {
      body = (role === 'assistant')
        ? window.NutriFitMarkdown.render(text)
        : window.NutriFitMarkdown.escapeHtml(text).replace(/\n/g, '<br>');
    } else {
      body = this.escapeHtml(text).replace(/\n/g, '<br>');
    }
    div.innerHTML = `${badge}<div class="ai-text">${body}</div>`;

    this.messagesContainer.appendChild(div);
    this.scrollToBottom();
  }

  appendImageMessage(imageUrl) {
    const allowedImages = new Set([
      this.systemImage,
      'images/ai1.jpg',
      'images/ai2.jpg',
      'images/ai3.jpg'
    ]);

    const safeImage = allowedImages.has(imageUrl)
      ? imageUrl
      : this.systemImage;

    const wrapper = document.createElement('div');
    wrapper.className = 'ai-message assistant system-image-message';

    const image = document.createElement('img');
    image.src = safeImage;
    image.alt = 'NutriFit System Mode response image';
    image.loading = 'lazy';

    wrapper.appendChild(image);
    this.messagesContainer.appendChild(wrapper);
    this.scrollToBottom();
  }

  appendComparisonResults(results) {
    const wrapper = document.createElement('div');
    wrapper.className = 'ai-comparison-wrapper';

    wrapper.innerHTML =
      '<div class="comparison-header">Multi-AI Comparison Results</div>';

    (results || []).forEach(res => {
      const bubble = document.createElement('div');

      bubble.className =
        `ai-message assistant comparison-bubble ${res.success ? '' : 'error'}`;

      if (res.success) {
        const providerNames = {
          custom: 'Custom AI',
          groq: 'Groq',
          cloudflare: 'Cloudflare Workers AI'
        };

        const badge = `<div class="ai-badge">${providerNames[res.provider] || this.escapeHtml(res.provider || '')} \u2022 ${res.responseTimeMs || 0}ms</div>`;

        bubble.innerHTML =
          `${badge}<div class="ai-text">${(window.NutriFitMarkdown ? window.NutriFitMarkdown.render(res.response || '') : this.escapeHtml(res.response || '').replace(/\n/g, '<br>'))}</div>`;
      } else {
        bubble.innerHTML =
          `<div class="ai-badge">Error</div><div class="ai-text error-text">${this.escapeHtml(res.error || 'Failed')}</div>`;
      }

      wrapper.appendChild(bubble);
    });

    this.messagesContainer.appendChild(wrapper);
    this.scrollToBottom();
  }

  scrollToBottom() {
    this.messagesContainer.scrollTop =
      this.messagesContainer.scrollHeight;
  }

  setLoading(isLoading) {
    this.sendBtn.disabled = isLoading;
    this.input.disabled = isLoading;

    if (this.providerSelect) {
      this.providerSelect.disabled = isLoading;
    }

    if (this.typingIndicator) {
      if (window.gsap) {
        if (isLoading) {
          this.typingIndicator.style.display = 'flex';

          window.gsap.killTweensOf(this.typingIndicator);
          window.gsap.fromTo(
            this.typingIndicator,
            { opacity: 0, y: 8 },
            {
              opacity: 1,
              y: 0,
              duration: 0.25,
              ease: 'power2.out'
            }
          );
        } else {
          window.gsap.killTweensOf(this.typingIndicator);
          window.gsap.to(this.typingIndicator, {
            opacity: 0,
            y: -4,
            duration: 0.18,
            onComplete: () => {
              this.typingIndicator.style.display = 'none';
            }
          });
        }
      } else {
        this.typingIndicator.style.display =
          isLoading ? 'flex' : 'none';
      }
    }

    if (this.errorMsg) {
      this.errorMsg.style.display = 'none';
    }

    if (isLoading) this.scrollToBottom();
  }

  setMode(mode) {
    this.mode = mode;

    if (mode === 'system') {
      if (this.headerTitle) {
        this.headerTitle.textContent = 'NutriFit System AI';
      }

      this.returnBtn.hidden = false;

      if (this.providerSelect) {
        const custom = this.providerSelect.querySelector('option[value="custom"]');
        const compare = this.providerSelect.querySelector('option[value="compare"]');

        if (custom) custom.hidden = true;
        if (compare) compare.hidden = true;

        if (['custom', 'compare'].includes(this.providerSelect.value)) {
          this.providerSelect.value = 'auto';
        }
      }

      this.input.placeholder = 'Ask about NutriFit code, backend, database, or architecture...';
    } else {
      if (this.headerTitle) {
        this.headerTitle.textContent = 'NutriFit AI Assistant + Coach Ian';
      }

      this.returnBtn.hidden = true;

      if (this.providerSelect) {
        const custom = this.providerSelect.querySelector('option[value="custom"]');
        const compare = this.providerSelect.querySelector('option[value="compare"]');

        if (custom) custom.hidden = false;
        if (compare) compare.hidden = false;

        this.providerSelect.value = this.coachProvider;
      }

      this.input.placeholder =
        'Ask about meals, workouts, or nutrition...';
    }
  }

  async activateSystemMode() {
    const user = getUser();

    if (!user || !['admin', 'super_admin'].includes(user.role)) {
      this.showError('System Mode is restricted to administrators.');
      return;
    }

    this.setLoading(true);

    try {
      const apiResult = await apiPost('/ai/system-mode/activate', {});
      const result = apiResult.data || apiResult;

      if (!result || result.mode !== 'system') {
        throw new Error(apiResult.message || 'System Mode activation failed.');
      }

      this.systemConversationId = null;
      this.setMode('system');
      this.clearMessages();

      // The uploaded image is the first System Mode chat message.
      this.appendImageMessage(result.image_url || this.systemImage);

      this.appendMessage(
        'assistant',
        'System Mode activated. Ask me about NutriFit architecture, backend, frontend, database, or code.'
      );

    } catch (error) {
      console.error('System Mode activation error:', error);
      this.showError(error.message || 'Unable to activate System Mode.');
    } finally {
      this.setLoading(false);
      this.input.focus();
    }
  }

  returnToCoachMode() {
    this.setMode('coach');
    this.clearMessages();

    this.appendMessage(
      'assistant',
      'Hello! Ask me about nutrition, workouts, macros, or fitness goals. I use your profile for personalized answers.'
    );
  }

  async sendMessage() {
    const text = this.input.value.trim();
    if (!text) return;

    const normalized = text.toLowerCase().trim();

    if (
      this.mode === 'coach' &&
      normalized === 'start system ai not nutrifit ai'
    ) {
      this.input.value = '';
      await this.activateSystemMode();
      return;
    }

    if (
      this.mode === 'system' &&
      normalized === 'return to coach mode'
    ) {
      this.input.value = '';
      this.returnToCoachMode();
      return;
    }

    const selectedProvider = this.providerSelect
      ? this.providerSelect.value
      : 'auto';

    const isCompare =
      this.mode === 'coach' && selectedProvider === 'compare';

    if (this.mode === 'coach') {
      this.coachProvider = selectedProvider;
    }

    this.appendMessage('user', text);
    this.input.value = '';
    this.setLoading(true);

    try {
      let path;
      let payload;

      if (this.mode === 'system') {
        path = '/ai/system-chat';

        payload = {
          message: text,
          conversation_id: this.systemConversationId,
          provider: selectedProvider
        };
      } else {
        path = isCompare ? '/ai/compare' : '/ai/chat';

        payload = {
          message: text,
          conversation_id: this.conversationId
        };

        if (!isCompare && selectedProvider !== 'auto') {
          payload.provider = selectedProvider;
        }
      }

      const apiResult = await apiPost(path, payload);
      const result = apiResult.data || apiResult;

      if (this.mode === 'system') {
        if (result.conversation_id) {
          this.systemConversationId = result.conversation_id;
        }

        this.appendMessage(
          'assistant',
          result.response || 'No response.',
          result.provider || selectedProvider,
          result.responseTimeMs || null
        );

        if (result.image_response === true) {
          this.appendImageMessage(result.image_url || this.systemImage);
        }
      } else {
        if (result.conversation_id) {
          this.conversationId = result.conversation_id;
        }

        if (isCompare) {
          this.appendComparisonResults(
            result.results || result.data || []
          );
        } else {
          const responseText =
            result.response ||
            (result.data && result.data.response) ||
            'No response.';

          this.appendMessage(
            'assistant',
            responseText,
            result.provider || selectedProvider,
            result.responseTimeMs || null
          );
        }
      }

    } catch (error) {
      console.error('Chat error:', error);
      this.showError(
        error.message || 'An error occurred. Please try again.'
      );
    } finally {
      this.setLoading(false);
      this.input.focus();
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (
    typeof getToken !== 'function' ||
    !getToken() ||
    !getUser()
  ) {
    window.location.href = 'index.html';
    return;
  }

  window.aiChat = new AIChatAssistant('ai-chat-widget');

  const chatWidget = document.getElementById('ai-chat-widget');

  if (chatWidget && window.gsap) {
    window.gsap.fromTo(
      chatWidget,
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.55,
        ease: 'power2.out'
      }
    );
  }
});

