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

  const links = [
    ['dashboard.html', '&#8962;', 'Dashboard'],
    ['nutrition.html', '&#9678;', 'Meals'],
    ['workouts.html', '&#9635;', 'Workouts'],
    ['progress.html', '&#8599;', 'Progress'],
    ['attendance.html', '&#128197;', 'Attendance'],
    ['ai-chat.html', '&#10024;', 'AI Chat'],
    ['loyalty.html', '&#9733;', 'Rewards'],
    ['settings.html', '&#9881;', 'Settings']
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
          <span class="nav-icon" aria-hidden="true">${icon}</span>
          <span>${label}</span>
        </a>
      `).join('')}

      <a href="#" class="logout" id="navLogoutBtn">
        <span class="nav-icon" aria-hidden="true">&#10162;</span>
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
          <span class="coach-ian-icon" aria-hidden="true">&#9675;</span>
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

  // If profile has all core data, onboarding is complete - progress forward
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
    return null; // onboarding complete
  }

  // Otherwise, show profile page to fill missing core data
  return 'profile.html';
}
