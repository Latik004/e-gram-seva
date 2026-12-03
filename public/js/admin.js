/**
 * Logic for Gram Panchayat Admin Portal (admin.html)
 */

let adminServicesList = [];
let currentReviewUid = null;

document.addEventListener('DOMContentLoaded', () => {
  const user = getCurrentUser();
  if (user && getToken() && user.role === 'admin') {
    showAdminDashboard(user);
  } else {
    showAdminLogin();
  }

  setupAdminLogin();
  setupAdminTabs();
  setupReviewModal();
  setupNoticeForm();
  setupServiceForm();

  document.getElementById('adminLogoutBtn').addEventListener('click', () => {
    clearAuth();
    window.location.reload();
  });
});

function showAdminLogin() {
  document.getElementById('adminLoginSection').classList.remove('hidden');
  document.getElementById('adminDashboardSection').classList.add('hidden');
  document.getElementById('adminLogoutBtn').classList.add('hidden');
}

function showAdminDashboard(user) {
  document.getElementById('adminLoginSection').classList.add('hidden');
  document.getElementById('adminDashboardSection').classList.remove('hidden');
  document.getElementById('adminLogoutBtn').classList.remove('hidden');
  document.getElementById('adminSubtitle').textContent = `Logged in as ${user.full_name}`;

  loadAdminServices();
  loadAdminApplications();
  loadAdminNotices();
  loadAdminCitizens();
}

function setupAdminLogin() {
  document.getElementById('fillDemoAdminBtn').addEventListener('click', () => {
    document.getElementById('adminIdentifier').value = 'admin@grampanchayat.gov.in';
    document.getElementById('adminPassword').value = 'admin123';
  });

  document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('adminLoginAlert');

    const identifier = document.getElementById('adminIdentifier').value.trim();
    const password = document.getElementById('adminPassword').value;

    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password, expectedRole: 'admin' })
      });
      saveAuth(data.token, data.user);
      showAdminDashboard(data.user);
    } catch (err) {
      showAlert('adminLoginAlert', err.message, 'error');
    }
  });
}

function setupAdminTabs() {
  document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.admintab;
      document.querySelectorAll('.admin-tab-panel').forEach((p) => p.classList.add('hidden'));
      document.getElementById(`admintab-${tab}`).classList.remove('hidden');

      document.querySelectorAll('.admin-tab-btn').forEach((b) => {
        b.className = b.dataset.admintab === tab
          ? 'admin-tab-btn px-4 py-2 rounded text-sm font-semibold bg-gov-blue text-white'
          : 'admin-tab-btn px-4 py-2 rounded text-sm font-semibold bg-white border border-slate-300 text-slate-700';
      });
    });
  });

  document.getElementById('adminSearchInput').addEventListener('input', loadAdminApplications);
  document.getElementById('adminStatusFilter').addEventListener('change', loadAdminApplications);
  document.getElementById('adminServiceFilter').addEventListener('change', loadAdminApplications);
}

async function loadAdminApplications() {
  const search = document.getElementById('adminSearchInput').value.trim();
  const status = document.getElementById('adminStatusFilter').value;
  const serviceId = document.getElementById('adminServiceFilter').value;

  const params = new URLSearchParams({ search, status, serviceId });
  const tbody = document.getElementById('adminApplicationsBody');

  try {
    const data = await apiFetch(`/api/applications/admin/all?${params.toString()}`);
    const apps = data.applications || [];

    // Update stats when unfiltered
    if (!search && status === 'All' && serviceId === 'All') {
      document.getElementById('adminStatTotal').textContent = apps.length;
      document.getElementById('adminStatPending').textContent = apps.filter((a) => ['Submitted', 'Under Review'].includes(a.status)).length;
      document.getElementById('adminStatApproved').textContent = apps.filter((a) => a.status === 'Approved').length;
    }

    if (apps.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-slate-500">No applications match your filters.</td></tr>';
      return;
    }

    tbody.innerHTML = apps.map((a) => `
      <tr>
        <td class="py-3 px-3 font-semibold text-gov-blue">${escapeHtml(a.application_uid)}</td>
        <td class="py-3 px-3">${escapeHtml(a.applicant_name)}</td>
        <td class="py-3 px-3">${escapeHtml(a.service_name)}</td>
        <td class="py-3 px-3">${escapeHtml(a.mobile)}</td>
        <td class="py-3 px-3 text-slate-600">${formatDate(a.created_at)}</td>
        <td class="py-3 px-3">${renderStatusBadge(a.status)}</td>
        <td class="py-3 px-3">
          <button type="button" onclick="openReviewModal('${escapeHtml(a.application_uid)}')"
            class="bg-gov-blue text-white px-3 py-1 rounded text-xs font-semibold hover:opacity-95">
            Review
          </button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-red-700">${escapeHtml(err.message)}</td></tr>`;
  }
}

function setupReviewModal() {
  document.getElementById('closeReviewModalBtn').addEventListener('click', () => {
    document.getElementById('reviewModal').classList.add('hidden');
  });

  document.getElementById('reviewStatusForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await submitStatusUpdate(
      document.getElementById('revStatusSelect').value,
      document.getElementById('revRemarksInput').value
    );
  });

  document.getElementById('quickApproveBtn').addEventListener('click', async () => {
    const remarks = document.getElementById('revRemarksInput').value.trim() || 'Verified and approved by Gram Panchayat.';
    await submitStatusUpdate('Approved', remarks);
  });
}

async function openReviewModal(uid) {
  currentReviewUid = uid;
  hideAlert('reviewAlert');

  try {
    const data = await apiFetch(`/api/applications/admin/${encodeURIComponent(uid)}`);
    const a = data.application;
    let details = {};
    try {
      details = a.details_json ? JSON.parse(a.details_json) : {};
    } catch {}

    document.getElementById('revUid').textContent = a.application_uid;
    document.getElementById('revService').textContent = a.service_name;
    document.getElementById('revName').textContent = a.applicant_name;
    document.getElementById('revFather').textContent = a.father_or_husband_name;
    document.getElementById('revMobile').textContent = a.mobile;
    document.getElementById('revDobGender').textContent = `${a.dob || '-'} / ${a.gender || '-'}`;
    document.getElementById('revWard').textContent = a.ward_no || '-';
    document.getElementById('revAadhaar').textContent = a.aadhaar_last4 ? `XXXX-XXXX-${a.aadhaar_last4}` : 'Not provided';
    document.getElementById('revAddress').textContent = a.address;
    document.getElementById('revDetails').textContent =
      [details.purpose, details.extra_info].filter(Boolean).join(' | ') || 'None';

    const docRow = document.getElementById('revDocRow');
    if (a.document_path) {
      const token = encodeURIComponent(getToken() || '');
      docRow.innerHTML = `<strong>Uploaded Document:</strong> <a href="/api/applications/${encodeURIComponent(a.application_uid)}/document?token=${token}" class="text-gov-blue underline font-semibold">Download ${escapeHtml(a.document_original_name || 'Document')}</a>`;
    } else {
      docRow.innerHTML = '<strong>Uploaded Document:</strong> <span class="text-slate-500">No file uploaded</span>';
    }

    document.getElementById('revStatusSelect').value = a.status;
    document.getElementById('revRemarksInput').value = a.admin_remarks || '';
    document.getElementById('reviewModal').classList.remove('hidden');
  } catch (err) {
    alert(err.message);
  }
}

async function submitStatusUpdate(status, admin_remarks) {
  if (!currentReviewUid) return;
  try {
    const data = await apiFetch(`/api/applications/admin/${encodeURIComponent(currentReviewUid)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, admin_remarks })
    });
    showAlert('reviewAlert', data.message, 'success');
    loadAdminApplications();
  } catch (err) {
    showAlert('reviewAlert', err.message, 'error');
  }
}

function setupNoticeForm() {
  document.getElementById('publishNoticeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('noticeAlert');

    const formData = new FormData();
    formData.append('title', document.getElementById('noticeTitle').value.trim());
    formData.append('category', document.getElementById('noticeCategory').value);
    formData.append('event_date', document.getElementById('noticeEventDate').value);
    formData.append('description', document.getElementById('noticeDescription').value.trim());

    const fileInput = document.getElementById('noticeAttachment');
    if (fileInput.files.length > 0) {
      formData.append('attachment', fileInput.files[0]);
    }

    try {
      const data = await apiFetch('/api/notices', {
        method: 'POST',
        body: formData
      });
      showAlert('noticeAlert', data.message, 'success');
      e.target.reset();
      loadAdminNotices();
    } catch (err) {
      showAlert('noticeAlert', err.message, 'error');
    }
  });
}

async function loadAdminNotices() {
  const container = document.getElementById('adminNoticesList');
  try {
    const data = await apiFetch('/api/notices');
    const notices = data.notices || [];
    if (notices.length === 0) {
      container.innerHTML = '<p class="text-slate-500">No notices published yet.</p>';
      return;
    }

    container.innerHTML = notices.map((n) => `
      <div class="border border-slate-200 rounded p-3 flex justify-between items-start gap-3">
        <div>
          <span class="text-xs font-semibold text-gov-blue">${escapeHtml(n.category)}</span>
          <h4 class="font-bold text-slate-800">${escapeHtml(n.title)}</h4>
          <p class="text-xs text-slate-600 mt-1">${escapeHtml(n.description)}</p>
        </div>
        <button type="button" onclick="deleteNotice(${n.id})"
          class="text-xs text-red-700 border border-red-300 px-2.5 py-1 rounded hover:bg-red-50 shrink-0">
          Delete
        </button>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="text-red-700">${escapeHtml(err.message)}</p>`;
  }
}

async function deleteNotice(id) {
  if (!confirm('Delete this notice?')) return;
  try {
    await apiFetch(`/api/notices/${id}`, { method: 'DELETE' });
    loadAdminNotices();
  } catch (err) {
    alert(err.message);
  }
}

function setupServiceForm() {
  document.getElementById('cancelEditServiceBtn').addEventListener('click', resetServiceForm);

  document.getElementById('serviceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert('serviceAlert');

    const editId = document.getElementById('editServiceId').value;
    const payload = {
      name: document.getElementById('svcName').value.trim(),
      category: document.getElementById('svcCategory').value.trim(),
      description: document.getElementById('svcDescription').value.trim(),
      required_docs: document.getElementById('svcDocs').value.trim(),
      processing_days: Number(document.getElementById('svcDays').value) || 7,
      fee: Number(document.getElementById('svcFee').value) || 0
    };

    try {
      const url = editId ? `/api/services/${editId}` : '/api/services';
      const method = editId ? 'PUT' : 'POST';
      const data = await apiFetch(url, { method, body: JSON.stringify(payload) });

      showAlert('serviceAlert', data.message, 'success');
      resetServiceForm();
      loadAdminServices();
    } catch (err) {
      showAlert('serviceAlert', err.message, 'error');
    }
  });
}

function resetServiceForm() {
  document.getElementById('serviceForm').reset();
  document.getElementById('editServiceId').value = '';
  document.getElementById('serviceFormHeading').textContent = 'Add New Government Service';
  document.getElementById('cancelEditServiceBtn').classList.add('hidden');
}

async function loadAdminServices() {
  try {
    const data = await apiFetch('/api/services?includeInactive=1');
    adminServicesList = data.services || [];

    // Populate filter dropdown
    const filter = document.getElementById('adminServiceFilter');
    filter.innerHTML = '<option value="All">All Services</option>' +
      adminServicesList.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');

    const tbody = document.getElementById('adminServicesBody');
    tbody.innerHTML = adminServicesList.map((s) => `
      <tr>
        <td class="py-2.5 px-3 font-semibold text-gov-blue">${escapeHtml(s.name)}</td>
        <td class="py-2.5 px-3">${escapeHtml(s.category)}</td>
        <td class="py-2.5 px-3">${s.processing_days} days / ${s.fee > 0 ? 'Rs. ' + s.fee : 'Free'}</td>
        <td class="py-2.5 px-3">
          <span class="badge ${s.is_active ? 'badge-approved' : 'badge-rejected'}">
            ${s.is_active ? 'Active' : 'Inactive'}
          </span>
        </td>
        <td class="py-2.5 px-3 space-x-2">
          <button type="button" onclick="editService(${s.id})" class="text-xs text-gov-blue underline font-semibold">Edit</button>
          <button type="button" onclick="toggleService(${s.id}, ${s.is_active ? 0 : 1})" class="text-xs text-slate-700 underline">
            ${s.is_active ? 'Disable' : 'Enable'}
          </button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.error(err);
  }
}

function editService(id) {
  const s = adminServicesList.find((item) => item.id === id);
  if (!s) return;
  document.getElementById('editServiceId').value = s.id;
  document.getElementById('svcName').value = s.name;
  document.getElementById('svcCategory').value = s.category;
  document.getElementById('svcDescription').value = s.description;
  document.getElementById('svcDocs').value = s.required_docs;
  document.getElementById('svcDays').value = s.processing_days;
  document.getElementById('svcFee').value = s.fee;
  document.getElementById('serviceFormHeading').textContent = `Edit Service: ${s.name}`;
  document.getElementById('cancelEditServiceBtn').classList.remove('hidden');
}

async function toggleService(id, newActive) {
  try {
    await apiFetch(`/api/services/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: newActive })
    });
    loadAdminServices();
  } catch (err) {
    alert(err.message);
  }
}

async function loadAdminCitizens() {
  const tbody = document.getElementById('adminCitizensBody');
  try {
    const data = await apiFetch('/api/auth/citizens');
    const citizens = data.citizens || [];
    document.getElementById('adminStatCitizens').textContent = citizens.length;

    if (citizens.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" class="py-4 text-center text-slate-500">No citizens registered yet.</td></tr>';
      return;
    }

    tbody.innerHTML = citizens.map((c) => `
      <tr>
        <td class="py-3 px-3 font-semibold text-gov-blue">${escapeHtml(c.full_name)}</td>
        <td class="py-3 px-3">${escapeHtml(c.mobile)}</td>
        <td class="py-3 px-3">${escapeHtml(c.ward_no || '-')}</td>
        <td class="py-3 px-3 text-slate-600">${escapeHtml(c.address || '-')}</td>
        <td class="py-3 px-3 font-semibold">${c.total_applications}</td>
        <td class="py-3 px-3 text-gov-green font-semibold">${c.approved_applications || 0}</td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" class="py-4 text-center text-red-700">${escapeHtml(err.message)}</td></tr>`;
  }
}
