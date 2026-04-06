// LearnTrack Portal Engine - Maximum Reliability Edition

const API_BASE = (window.location.protocol === 'file:') ? 'http://localhost:5000' : '';
const PAGE_BASE = (window.location.protocol === 'file:') ? window.location.href.substring(0, window.location.href.lastIndexOf('/') + 1) : '/';

async function fetchAPI(url, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { 
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
  try {
    const res = await fetch(API_BASE + url, { ...options, headers });
    if (res.status === 401 || res.status === 403) { logout(); return null; }
    if (!res.ok) { 
      const e = await res.json().catch(() => ({})); 
      throw new Error(e.error || 'Server Error: ' + res.status); 
    }
    return res.json();
  } catch (err) {
    console.error('[Engine] Fetch Error:', err);
    throw err;
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.replace(PAGE_BASE + 'index.html');
}

// ── UNIVERSAL PORTAL LOGIC ──────────────────────────────────
if (document.getElementById('loginForm')) {
  console.log('Universal Portal Logic Initialized.');

  document.getElementById('togglePwd')?.addEventListener('click', function() {
    const p = document.getElementById('user_password');
    if (p.type === 'password') { p.type = 'text'; this.textContent = 'Hide'; }
    else { p.type = 'password'; this.textContent = 'Show'; }
  });

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginBtn');
    const orig = btn.innerHTML;
    
    // UI State
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-2"></i>Verifying...';

    const email    = document.getElementById('user_email').value.trim();
    const password = document.getElementById('user_password').value;
    const role     = document.getElementById('role').value;

    try {
      const res = await fetch(API_BASE + '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, role })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Identity rejection');

      // Success Sequence
      localStorage.setItem('token', data.token);
      localStorage.setItem('user',  JSON.stringify(data.user));

      Swal.fire({
        icon: 'success', title: 'Identity Verified!', text: 'Launching your dashboard...',
        showConfirmButton: false, timer: 800, background: '#0f172a', color: '#fff'
      });

      // Immediate & Robust Redirect
      window.location.replace(PAGE_BASE + data.user.role + '.html');

    } catch (err) {
      Swal.fire({
        icon: 'error', title: 'Portal Denial', text: err.message,
        confirmButtonColor: '#14b8a6', background: '#0f172a', color: '#fff'
      });
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  });

  // DB Initialization
  document.getElementById('initDB')?.addEventListener('click', async () => {
    try {
      btn = document.getElementById('initDB');
      btn.innerHTML = '<i class="fa-solid fa-sync fa-spin"></i> Initializing...';
      const d = await fetchAPI('/api/auth/init', { method: 'POST' });
      btn.innerHTML = '<i class="fa-solid fa-bolt-lightning mr-1"></i> Quick Demo Setup (Run First)';
      Swal.fire({ icon:'success', title:'Data Prepared', text: d.message, background:'#0f172a', color:'#fff' });
    } catch (e) {
      Swal.fire({ icon:'error', title:'Error', text: e.message, background:'#0f172a', color:'#fff' });
    }
  });
}
// ── DOWNLOAD ENGINE ──────────────────────────────────
async function downloadFile(url, filename) {
  const btn = event.currentTarget;
  const orig = btn.innerHTML;
  try {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i>Preparing...';
    
    const token = localStorage.getItem('token');
    const res = await fetch(API_BASE + url, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Identity verification failed for download');
    }

    const contentType = res.headers.get('Content-Type');
    if (contentType && contentType.includes('application/json')) {
      const json = await res.json();
      throw new Error(json.error || 'Could not generate report content');
    }
    
    const blob = await res.blob();
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    Swal.fire({ icon:'success', title:'Ready', text:'Report downloaded successfully', timer:1500, showConfirmButton:false, background:'#0a1020', color:'#fff' });
  } catch (e) {
    Swal.fire({ icon:'error', title:'Download Error', text:e.message, background:'#0a1020', color:'#fff' });
  } finally {
    btn.disabled = false;
    btn.innerHTML = orig;
  }
}
