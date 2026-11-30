/* NutriFit responsive navigation shell */
function bootShell(activePage = '') {
  if (!getToken() || !getUser()) { window.location.href = 'index.html'; return; }
  const app = document.getElementById('app');
  if (!app || document.querySelector('.sidebar')) return;
  const user = getUser();
  const chip = document.getElementById('userChip');
  if (chip) chip.textContent = user.full_name || user.email || 'Member';
  const links = [
    ['dashboard.html','⌂','Dashboard'],
    ['nutrition.html','◉','Meals'],
    ['workouts.html','▣','Workouts'],
    ['progress.html','↗','Progress'],
    ['loyalty.html','✦','Rewards'],
    ['settings.html','⚙','Settings']
  ];
  const sidebar = `<aside class="sidebar"><div class="brand">NutriFit<span>YOUR FITNESS COMPANION</span></div>
    ${links.map(([href,icon,label])=>`<a href="${href}" class="${activePage===href?'active':''}"><span class="nav-icon">${icon}</span><span>${label}</span></a>`).join('')}
    <a href="#" class="logout" id="navLogoutBtn"><span class="nav-icon">↪</span><span>Logout</span></a></aside>`;
  app.insertAdjacentHTML('afterbegin', sidebar);
  document.getElementById('navLogoutBtn')?.addEventListener('click', e => {
    e.preventDefault(); if(confirm('Log out of NutriFit?')) { clearSession(); location.href='index.html'; }
  });
  const oldCoach = document.getElementById('coachIanMessengerBtn');
  if (!oldCoach) {
    document.body.insertAdjacentHTML('beforeend', `<a href="https://m.me/ian.gabriel.lorenzo.2024" target="_blank" rel="noopener noreferrer" id="coachIanMessengerBtn" aria-label="Chat with Coach Ian" style="position:fixed;right:24px;bottom:24px;z-index:999;display:flex;align-items:center;gap:9px;padding:13px 18px;border-radius:30px;background:#1677e8;color:white;font-weight:700;box-shadow:0 8px 25px #0005">● <span>Chat with Coach Ian</span></a>`);
  }
}
async function getOnboardingNextStep() {
  const profileResponse = await apiGet('/users/profile');
  const profile = profileResponse.profile || profileResponse;
  const complete = profile && profile.age != null && profile.sex && profile.height_cm != null && profile.weight_kg != null && profile.activity_factor != null;
  if (!complete) return 'profile.html';
  const assessment = await apiGet('/workouts/assessment');
  if (!assessment.mobilityCompleted) return 'mobility.html';
  if (!assessment.completed) return 'workout-assessment.html';
  return null;
}
