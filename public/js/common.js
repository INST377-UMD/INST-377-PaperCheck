const STATUS_INFO = {
  ok: {
    label: 'No notices',
    verdict: 'No retraction or correction notice found',
    detail: 'Crossref and Retraction Watch have no notice on record for this paper. This is not a judgment that the paper is correct.'
  },
  corrected: {
    label: 'Corrected',
    verdict: 'A correction was published',
    detail: 'The publisher issued a correction or erratum. Read it before citing the paper.'
  },
  concern: {
    label: 'Expression of concern',
    verdict: 'The publisher has flagged doubts',
    detail: 'An expression of concern means the publisher is investigating or doubts the findings. Treat the results with caution.'
  },
  retracted: {
    label: 'Retracted',
    verdict: 'This paper was retracted',
    detail: 'The paper was withdrawn. Do not cite it as valid evidence.'
  }
};

const DOI_PATTERN = /^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)?10\.\d{4,9}\/\S+$/i;

const Toast = Swal.mixin({
  toast: true,
  position: 'bottom-end',
  showConfirmButton: false,
  timer: 2600,
  timerProgressBar: true
});

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`);
  return body;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function badge(status) {
  const info = STATUS_INFO[status] || STATUS_INFO.ok;
  return `<span class="badge badge-${status}">${info.label}</span>`;
}

function formatDate(value) {
  if (!value) return 'Unknown date';
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function looksLikeDoi(value) {
  return DOI_PATTERN.test(value.trim());
}

function renderLookupList(container, lookups) {
  if (!lookups.length) {
    container.innerHTML = '<p class="empty">No papers have been checked yet. Be the first.</p>';
    return;
  }
  container.innerHTML = `<ul class="list">${lookups.map((l) => `
    <li>
      ${badge(l.status)}
      <div class="list-main">
        <a class="list-title" href="/check?doi=${encodeURIComponent(l.doi)}">${escapeHtml(l.title || l.doi)}</a>
        <div class="list-sub">${escapeHtml(l.journal || l.doi)} · checked ${formatDate(l.created_at)}</div>
      </div>
    </li>`).join('')}</ul>`;
}

async function loadRecentLookups(container, limit = 8) {
  try {
    const { lookups } = await api(`/api/lookups?limit=${limit}`);
    renderLookupList(container, lookups);
  } catch (error) {
    container.innerHTML = `<p class="empty">Recent checks are unavailable: ${escapeHtml(error.message)}</p>`;
  }
}
