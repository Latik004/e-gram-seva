/**
 * Logic for Public Home Page (index.html)
 */

let allNotices = [];

document.addEventListener('DOMContentLoaded', () => {
  // Update header button if already logged in as citizen
  const user = getCurrentUser();
  if (user && user.role === 'citizen') {
    const navBtn = document.getElementById('navCitizenLink');
    navBtn.textContent = 'Go to My Dashboard';
    navBtn.href = '/citizen.html';
  }

  setupAuthTabs();
  setupTrackForm();
  setupNoticeFilters();
  loadPublicServices();
  loadPublicNotices();
});

function setupAuthTabs() {
  const tabLoginBtn = document.getElementById('tabLoginBtn');
  const tabRegisterBtn = document.getElementById('tabRegisterBtn');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  tabLoginBtn.addEventListener('click', () => {
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    tabLoginBtn.className = 'px-4 py-2 bg-gov-blue text-white';
    tabRegisterBtn.className = 'px-4 py-2 bg-white text-slate-700 hover:bg-slate-50';
    hideAlert('authAlert');
  });

  tabRegisterBtn.addEventListener('click', () => {
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    tabRegisterBtn.className = 'px-4 py-2 bg-gov-blue text-white';
    tabLoginBtn.className = 'px-4 py-2 bg-white text-slate-700 hover:bg-slate-50';
    hideAlert('authAlert');
  });

  // Demo citizen fill button for easy testing
  document.getElementById('fillDemoCitizenBtn').addEventListener('click', () => {
    document.getElementById('loginIdentifier').value = '9876543210';
    document.getElementById('loginPassword').value = 'citizen123';
  });

  // Handle Citizen Login
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('authAlert');
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, expectedRole: 'citizen' })
      });
      saveAuth(data.token, data.user);
      window.location.href = '/citizen.html';
    } catch (err) {
      showAlert('authAlert', err.message, 'error');
    }
  });

  // Handle Citizen Registration
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('authAlert');

    const payload = {
      full_name: document.getElementById('regName').value.trim(),
      mobile: document.getElementById('regMobile').value.trim(),
      email: document.getElementById('regEmail').value.trim(),
      ward_no: document.getElementById('regWard').value.trim(),
      address: document.getElementById('regAddress').value.trim(),
      password: document.getElementById('regPassword').value
    };

    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      saveAuth(data.token, data.user);
      window.location.href = '/citizen.html';
    } catch (err) {
      showAlert('authAlert', err.message, 'error');
    }
  });
}

function setupTrackForm() {
  const form = document.getElementById('trackForm');
  const errorBox = document.getElementById('trackError');
  const resultBox = document.getElementById('trackResult');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');
    resultBox.classList.add('hidden');

    const uid = document.getElementById('trackUidInput').value.trim();
    if (!uid) return;

    try {
      const data = await apiFetch(`/api/applications/track/${encodeURIComponent(uid)}`);
      const app = data.application;

      document.getElementById('resUid').textContent = app.application_uid;
      document.getElementById('resStatusBadge').innerHTML = renderStatusBadge(app.status);
      document.getElementById('resService').textContent = app.service_name;
      document.getElementById('resCreated').textContent = formatDate(app.created_at);
      document.getElementById('resUpdated').textContent = formatDate(app.updated_at);

      const remarksRow = document.getElementById('resRemarksRow');
      if (app.admin_remarks) {
        document.getElementById('resRemarks').textContent = app.admin_remarks;
        remarksRow.classList.remove('hidden');
      } else {
        remarksRow.classList.add('hidden');
      }

      const certRow = document.getElementById('resCertRow');
      if (app.certificate_number) {
        document.getElementById('resCertNo').textContent = app.certificate_number;
        certRow.classList.remove('hidden');
      } else {
        certRow.classList.add('hidden');
      }

      resultBox.classList.remove('hidden');
    } catch (err) {
      errorBox.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  });
}

async function loadPublicServices() {
  const grid = document.getElementById('servicesGrid');
  try {
    const data = await apiFetch('/api/services');
    const services = data.services || [];

    if (services.length === 0) {
      grid.innerHTML = '<p class="text-sm text-slate-500">No services are currently listed.</p>';
      return;
    }

    grid.innerHTML = services.map((s) => `
      <div class="border border-slate-200 rounded-lg p-5 bg-slate-50 flex flex-col justify-between">
        <div>
          <span class="text-xs font-semibold text-gov-green uppercase">${escapeHtml(s.category)}</span>
          <h4 class="text-lg font-bold text-gov-blue mt-1">${escapeHtml(s.name)}</h4>
          <p class="text-sm text-slate-700 mt-2">${escapeHtml(s.description)}</p>
          <div class="mt-3 pt-3 border-t border-slate-200 text-xs text-slate-600 space-y-1">
            <p><strong>Required Documents:</strong> ${escapeHtml(s.required_docs)}</p>
            <p><strong>Processing Time:</strong> ${s.processing_days} working days &bull; <strong>Fee:</strong> ${s.fee > 0 ? 'Rs. ' + s.fee : 'Free'}</p>
          </div>
        </div>
        <div class="mt-4">
          <button
            type="button"
            onclick="handleApplyClick(${s.id})"
            class="w-full bg-gov-blue text-white py-2 rounded text-sm font-semibold hover:opacity-95"
          >
            Apply Now
          </button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    grid.innerHTML = `<p class="text-sm text-red-700">${escapeHtml(err.message)}</p>`;
  }
}

function handleApplyClick(serviceId) {
  const user = getCurrentUser();
  if (user && user.role === 'citizen') {
    window.location.href = `/citizen.html?serviceId=${serviceId}`;
  } else {
    document.getElementById('auth-section').scrollIntoView({ behavior: 'smooth' });
    showAlert('authAlert', 'Please log in or register as a Citizen first to apply for this service.', 'error');
  }
}

async function loadPublicNotices() {
  const container = document.getElementById('noticesList');
  try {
    const data = await apiFetch('/api/notices');
    allNotices = data.notices || [];
    renderNotices('All');
  } catch (err) {
    container.innerHTML = `<p class="text-sm text-red-700">${escapeHtml(err.message)}</p>`;
  }
}

function setupNoticeFilters() {
  const buttons = document.querySelectorAll('.notice-filter-btn');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => {
        b.className = 'notice-filter-btn px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 font-medium';
      });
      btn.className = 'notice-filter-btn px-3 py-1.5 rounded bg-gov-blue text-white font-medium';
      renderNotices(btn.dataset.noticeFilter);
    });
  });
}

function renderNotices(category) {
  const container = document.getElementById('noticesList');
  const filtered = category === 'All'
    ? allNotices
    : allNotices.filter((n) => n.category === category);

  if (filtered.length === 0) {
    container.innerHTML = '<p class="text-sm text-slate-500">No notices found in this category.</p>';
    return;
  }

  container.innerHTML = filtered.map((n) => `
    <div class="bg-white border border-slate-200 rounded-lg p-5">
      <div class="flex items-center justify-between gap-2 mb-2">
        <span class="text-xs font-semibold px-2.5 py-0.5 rounded bg-slate-100 text-gov-blue border border-slate-200">
          ${escapeHtml(n.category)}
        </span>
        <span class="text-xs text-slate-500">
          ${n.event_date ? 'Date: ' + formatDate(n.event_date) : 'Published: ' + formatDate(n.created_at)}
        </span>
      </div>
      <h4 class="text-base font-bold text-gov-blue">${escapeHtml(n.title)}</h4>
      <p class="text-sm text-slate-700 mt-2">${escapeHtml(n.description)}</p>
      ${n.attachment_path ? `
        <div class="mt-3">
          <a href="/api/notices/${n.id}/attachment" class="text-xs font-semibold text-gov-green underline">
            Download Attachment (${escapeHtml(n.attachment_original_name || 'File')})
          </a>
        </div>
      ` : ''}
    </div>
  `).join('');
}
