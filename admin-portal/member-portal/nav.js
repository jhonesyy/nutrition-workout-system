/* NutriFit responsive navigation shell */

function bootShell(activePage = '') {
  if (!getToken() || !getUser()) {
    window.location.href = 'index.html';
    return;
  }

  const app = document.getElementById('app');

  if (!app || document.querySelector('.sidebar')) return;

  const user = getUser();
  const chip = document.getElementById('userChip');

  if (chip) {
    chip.textContent = user.full_name || user.email || 'Member';
  }

  const icons = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    meals: '<path d="M3 2v7a3 3 0 0 0 6 0V2"/><path d="M6 2v20"/><path d="M15 2v8a3 3 0 0 0 6 0V2"/><path d="M18 13v9"/>',
    workouts: '<path d="m6.5 6.5 11 11"/><path d="m21 21-3-3"/><path d="m3 3 3 3"/><path d="m18 6 3-3"/><path d="m3 21 3-3"/><path d="M7 4 4 7"/><path d="m17 20 3-3"/><path d="m4 17 3 3"/><path d="m20 7-3-3"/>',
    challenges: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    progress: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/><path d="M15 9h4v4"/>',
    attendance: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/><path d="m9 16 2 2 4-4"/>',
    ai: '<path d="M12 3a2 2 0 0 1 2 2 2 2 0 0 0 2 2 2 2 0 0 1 0 4 2 2 0 0 0-2 2 2 2 0 0 1-4 0 2 2 0 0 0-2-2 2 2 0 0 1 0-4 2 2 0 0 0 2-2 2 2 0 0 1 2-2Z"/><path d="M19 14a1.5 1.5 0 0 0 1.5 1.5A1.5 1.5 0 0 1 19 17a1.5 1.5 0 0 0-1.5 1.5A1.5 1.5 0 0 0 16 17a1.5 1.5 0 0 1 1.5-1.5A1.5 1.5 0 0 0 19 14Z"/>',
    rewards: '<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a4 4 0 0 0 4 4M17 6h3v2a4 4 0 0 1-4 4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
    logout: '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>'
  };

  const makeIcon = name => `
    <svg viewBox="0 0 24 24"
         width="20"
         height="20"
         fill="none"
         stroke="currentColor"
         stroke-width="1.8"
         stroke-linecap="round"
         stroke-linejoin="round"
         focusable="false"
         aria-hidden="true">
      ${icons[name]}
    </svg>
  `;

  const links = [
    ['dashboard.html', 'dashboard', 'Dashboard'],
    ['nutrition.html', 'meals', 'Meals'],
    ['workouts.html', 'workouts', 'Workouts'],
    ['weekly-challenges.html', 'challenges', 'Challenges'],
    ['progress.html', 'progress', 'Progress'],
    ['attendance.html', 'attendance', 'Attendance'],
    ['ai-chat.html', 'ai', 'AI Chat'],
    ['loyalty.html', 'rewards', 'Rewards'],
    ['settings.html', 'settings', 'Settings']
  ];

  const sidebar = `
    <aside class="sidebar">
      <div class="brand">
        NutriFit
        <span>YOUR FITNESS COMPANION</span>
      </div>

      ${links.map(([href, icon, label]) => `
        <a href="${href}"
           class="${activePage === href ? 'active' : ''}"
           ${activePage === href ? 'aria-current="page"' : ''}>
          <span class="nav-icon">${makeIcon(icon)}</span>
          <span>${label}</span>
        </a>
      `).join('')}

      <a href="#" class="logout" id="navLogoutBtn">
        <span class="nav-icon">${makeIcon('logout')}</span>
        <span>Logout</span>
      </a>
    </aside>
  `;

  app.insertAdjacentHTML('afterbegin', sidebar);

  document.getElementById('navLogoutBtn')?.addEventListener('click', e => {
    e.preventDefault();

    if (confirm('Log out of NutriFit?')) {
      clearSession();
      location.href = 'index.html';
    }
  });

  // Coach Ian Messenger floating button.
  const oldCoach = document.getElementById('coachIanMessengerBtn');

  if (oldCoach) {
    oldCoach.className = 'coach-ian-fab';
    oldCoach.removeAttribute('style');
  } else {
    document.body.insertAdjacentHTML(
      'beforeend',
      `
        <a
          href="https://m.me/ian.gabriel.lorenzo.2024"
          target="_blank"
          rel="noopener noreferrer"
          id="coachIanMessengerBtn"
          class="coach-ian-fab"
          aria-label="Chat with Coach Ian"
        >
          <span class="coach-ian-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none"
                 stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>
            </svg>
          </span>
          <span>Chat with Coach Ian</span>
        </a>
      `
    );
  }
}

async function getOnboardingNextStep() {
  const profileResponse = await apiGet('/users/profile');
  const profileData = profileResponse?.data || profileResponse;
  const profile = profileData?.profile || profileData || {};

  const hasCoreData =
    profile.age != null &&
    profile.sex &&
    profile.height_cm != null &&
    profile.weight_kg != null;

  if (hasCoreData) {
    const assessmentResponse = await apiGet('/workouts/assessment');
    const assessment = assessmentResponse?.data || assessmentResponse;

    if (!assessment.mobilityCompleted) return 'mobility.html';
    if (!assessment.completed) return 'workout-assessment.html';
    return null;
  }

  return 'profile.html';
}