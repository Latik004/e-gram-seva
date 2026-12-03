/**
 * Logic for Citizen / Villager Portal (citizen.html)
 */

let citizenServices = [];
let myApplications = [];

document.addEventListener('DOMContentLoaded', () => {
  const user = getCurrentUser();
  if (!user || !getToken() || user.role !== 'citizen') {
    clearAuth();
    window.location.href = '/index.html#auth-section';
    return;
  }

  document.getElementById('citizenSubtitle').textContent = `${user.full_name} (${user.ward_no || 'Villager'})`;

  // Pre-fill application form with user profile details
  document.getElementById('applyName').value = user.full_name || '';
  document.getElementById('applyMobile').value = user.mobile || '';
  document.getElementById('applyWard').value = user.ward_no || '';
  document.getElementById('applyAddress').value = user.address || '';

  setupTabs();
  setupApplyForm();
  setupSearch();
  setupCertificateModal();

  document.getElementById('logoutBtn').addEventListener('click', () => {
    clearAuth();
    window.location.href = '/';
  });

  document.getElementById('notifNavBtn').addEventListener('click', () => {
    switchTab('notifications');
  });

  document.getElementById('markReadBtn').addEventListener('click', markNotificationsRead);

  loadServicesDropdown();
  loadMyApplications();
  loadNotifications();
  loadCitizenNotices();

  // If navigated with ?serviceId=..., open the Apply tab and pre-select service
  const params = new URLSearchParams(window.location.search);
  const preselectId = params.get('serviceId');
  if (preselectId) {
    switchTab('apply');
  }
});

function setupTabs() {
  document.querySelectorAll('.citizen-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
}

function switchTab(tabName) {
  document.querySelectorAll('.citizen-tab-panel').forEach((panel) => {
    panel.classList.add('hidden');
  });
  document.getElementById(`tab-${tabName}`).classList.remove('hidden');

  document.querySelectorAll('.citizen-tab-btn').forEach((btn) => {
    if (btn.dataset.tab === tabName) {
      btn.className = 'citizen-tab-btn px-4 py-2 rounded text-sm font-semibold bg-gov-blue text-white';
    } else {
      btn.className = 'citizen-tab-btn px-4 py-2 rounded text-sm font-semibold bg-white border border-slate-300 text-slate-700';
    }
  });
}

async function loadServicesDropdown() {
  const select = document.getElementById('applyServiceId');
  const infoBox = document.getElementById('serviceInfoBox');

  try {
    const data = await apiFetch('/api/services');
    citizenServices = data.services || [];

    select.innerHTML = '<option value="">-- Choose a Service --</option>' +
      citizenServices.map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${s.fee > 0 ? 'Rs. ' + s.fee : 'Free'})</option>`).join('');

    const params = new URLSearchParams(window.location.search);
    const preselectId = params.get('serviceId');
    if (preselectId) {
      select.value = preselectId;
      updateServiceInfoBox(preselectId);
    }

    select.addEventListener('change', () => updateServiceInfoBox(select.value));
  } catch (err) {
    showAlert('applyAlert', err.message, 'error');
  }

  function updateServiceInfoBox(id) {
    const svc = citizenServices.find((s) => String(s.id) === String(id));
    if (!svc) {
      infoBox.classList.add('hidden');
      return;
    }
    infoBox.innerHTML = `
      <p><strong>Required Documents:</strong> ${escapeHtml(svc.required_docs)}</p>
      <p><strong>Estimated Processing:</strong> ${svc.processing_days} working days &bull; <strong>Fee:</strong> ${svc.fee > 0 ? 'Rs. ' + svc.fee : 'Free'}</p>
    `;
    infoBox.classList.remove('hidden');
  }
}

function setupApplyForm() {
  const form = document.getElementById('applyForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('applyAlert');

    const formData = new FormData();
    formData.append('service_id', document.getElementById('applyServiceId').value);
    formData.append('applicant_name', document.getElementById('applyName').value.trim());
    formData.append('father_or_husband_name', document.getElementById('applyFatherName').value.trim());
    formData.append('dob', document.getElementById('applyDob').value);
    formData.append('gender', document.getElementById('applyGender').value);
    formData.append('mobile', document.getElementById('applyMobile').value.trim());
    formData.append('aadhaar_last4', document.getElementById('applyAadhaar4').value.trim());
    formData.append('ward_no', document.getElementById('applyWard').value.trim());
    formData.append('address', document.getElementById('applyAddress').value.trim());
    formData.append('purpose', document.getElementById('applyPurpose').value.trim());
    formData.append('extra_info', document.getElementById('applyExtraInfo').value.trim());

    const fileInput = document.getElementById('applyDocument');
    if (fileInput.files.length > 0) {
      formData.append('document', fileInput.files[0]);
    }

    try {
      const data = await apiFetch('/api/applications', {
        method: 'POST',
        body: formData
      });
      showAlert('applyAlert', data.message, 'success');
      form.reset();
      // Restore profile defaults
      const user = getCurrentUser();
      if (user) {
        document.getElementById('applyName').value = user.full_name || '';
        document.getElementById('applyMobile').value = user.mobile || '';
        document.getElementById('applyWard').value = user.ward_no || '';
        document.getElementById('applyAddress').value = user.address || '';
      }
      document.getElementById('serviceInfoBox').classList.add('hidden');
      loadMyApplications();
      loadNotifications();
    } catch (err) {
      showAlert('applyAlert', err.message, 'error');
    }
  });
}

async function loadMyApplications() {
  try {
    const data = await apiFetch('/api/applications/my');
    myApplications = data.applications || [];

    const total = myApplications.length;
    const approved = myApplications.filter((a) => a.status === 'Approved').length;
    const pending = myApplications.filter((a) => !['Approved', 'Rejected'].includes(a.status)).length;

    document.getElementById('statTotal').textContent = total;
    document.getElementById('statApproved').textContent = approved;
    document.getElementById('statPending').textContent = pending;

    renderApplicationsTable(myApplications);
  } catch (err) {
    document.getElementById('myApplicationsBody').innerHTML =
      `<tr><td colspan="6" class="py-4 text-center text-red-700">${escapeHtml(err.message)}</td></tr>`;
  }
}

function setupSearch() {
  document.getElementById('citizenSearchInput').addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();
    const filtered = myApplications.filter((a) =>
      a.application_uid.toLowerCase().includes(term) ||
      a.service_name.toLowerCase().includes(term) ||
      a.status.toLowerCase().includes(term)
    );
    renderApplicationsTable(filtered);
  });
}

function renderApplicationsTable(list) {
  const tbody = document.getElementById('myApplicationsBody');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-slate-500">No applications found. Click "+ Apply for a Document" to submit one.</td></tr>';
    return;
  }

  const token = encodeURIComponent(getToken() || '');

  tbody.innerHTML = list.map((a) => `
    <tr>
      <td class="py-3 px-3 font-semibold text-gov-blue">${escapeHtml(a.application_uid)}</td>
      <td class="py-3 px-3">${escapeHtml(a.service_name)}</td>
      <td class="py-3 px-3 text-slate-600">${formatDate(a.created_at)}</td>
      <td class="py-3 px-3">${renderStatusBadge(a.status)}</td>
      <td class="py-3 px-3 text-slate-600 max-w-xs">${escapeHtml(a.admin_remarks || '-')}</td>
      <td class="py-3 px-3 space-x-2 whitespace-nowrap">
        ${a.status === 'Approved' ? `
          <button type="button" onclick="openCertificate('${escapeHtml(a.application_uid)}')"
            class="bg-gov-green text-white px-2.5 py-1 rounded text-xs font-semibold hover:opacity-95">
            View Certificate
          </button>
        ` : ''}
        ${a.document_path ? `
          <a href="/api/applications/${encodeURIComponent(a.application_uid)}/document?token=${token}"
            class="text-gov-blue underline text-xs font-medium">
            Uploaded Doc
          </a>
        ` : ''}
      </td>
    </tr>
  `).join('');
}

function setupCertificateModal() {
  document.getElementById('closeCertModalBtn').addEventListener('click', () => {
    document.getElementById('certificateModal').classList.add('hidden');
  });
}

async function openCertificate(uid) {
  try {
    const data = await apiFetch(`/api/applications/${encodeURIComponent(uid)}/certificate`);
    const c = data.certificate;
    let details = {};
    try {
      details = c.details_json ? JSON.parse(c.details_json) : {};
    } catch {}

    document.getElementById('certServiceTitle').textContent = c.service_name.toUpperCase();
    document.getElementById('certNumber').textContent = c.certificate_number || '-';
    document.getElementById('certAppUid').textContent = c.application_uid;
    document.getElementById('certApplicantName').textContent = c.applicant_name;
    document.getElementById('certFatherName').textContent = c.father_or_husband_name;
    document.getElementById('certAddress').textContent = c.address;
    document.getElementById('certWard').textContent = c.ward_no || 'N/A';
    document.getElementById('certApprovedDate').textContent = formatDate(c.approved_at || c.updated_at);

    const extraRow = document.getElementById('certExtraRow');
    if (details.extra_info) {
      document.getElementById('certExtraInfo').textContent = details.extra_info;
      extraRow.classList.remove('hidden');
    } else {
      extraRow.classList.add('hidden');
    }

    document.getElementById('certificateModal').classList.remove('hidden');
  } catch (err) {
    alert(err.message);
  }
}

async function loadNotifications() {
  const container = document.getElementById('notificationsList');
  try {
    const data = await apiFetch('/api/applications/notifications');
    const items = data.notifications || [];
    const unread = items.filter((n) => !n.is_read).length;
    document.getElementById('unreadCountBadge').textContent = unread;

    if (items.length === 0) {
      container.innerHTML = '<p class="text-slate-500">No notifications yet.</p>';
      return;
    }

    container.innerHTML = items.map((n) => `
      <div class="p-3 rounded border ${n.is_read ? 'bg-white border-slate-200' : 'bg-blue-50 border-blue-200'}">
        <div class="flex justify-between items-center text-xs text-slate-500 mb-1">
          <span class="font-semibold text-gov-blue">${escapeHtml(n.application_uid || 'System')}</span>
          <span>${formatDate(n.created_at)}</span>
        </div>
        <p class="text-slate-800">${escapeHtml(n.message)}</p>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-red-700">${escapeHtml(err.message)}</p>`;
  }
}

async function markNotificationsRead() {
  try {
    await apiFetch('/api/applications/notifications/read', { method: 'PUT' });
    loadNotifications();
  } catch (err) {
    alert(err.message);
  }
}

async function loadCitizenNotices() {
  const container = document.getElementById('citizenNoticesList');
  try {
    const data = await apiFetch('/api/notices');
    const notices = data.notices || [];
    if (notices.length === 0) {
      container.innerHTML = '<p class="text-slate-500 text-sm">No notices published.</p>';
      return;
    }
    container.innerHTML = notices.map((n) => `
      <div class="border border-slate-200 rounded p-4 bg-slate-50">
        <div class="flex justify-between text-xs text-slate-500 mb-1">
          <span class="font-semibold text-gov-blue">${escapeHtml(n.category)}</span>
          <span>${n.event_date ? 'Date: ' + formatDate(n.event_date) : formatDate(n.created_at)}</span>
        </div>
        <h4 class="font-bold text-gov-blue text-sm">${escapeHtml(n.title)}</h4>
        <p class="text-xs text-slate-700 mt-1">${escapeHtml(n.description)}</p>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-red-700 text-sm">${escapeHtml(err.message)}</p>`;
  }
}
