const els = {};
let currentPaper = null;
let referenceChart = null;

function cacheElements() {
  ['check-form', 'check-q', 'check-submit', 'search-results', 'search-count', 'search-list', 'result', 'result-status',
    'result-title', 'result-meta', 'result-verdict', 'result-detail', 'result-link', 'explain-status', 'notices',
    'notice-list', 'references', 'reference-summary', 'reference-list', 'reference-chart', 'placeholder', 'recent-list']
    .forEach((id) => { els[id] = document.getElementById(id); });
}

function setBusy(busy) {
  els['check-submit'].disabled = busy;
  els['check-submit'].textContent = busy ? 'Checking…' : 'Check paper';
}

function hideSections() {
  ['search-results', 'result', 'notices', 'references', 'placeholder'].forEach((id) => { els[id].hidden = true; });
}

function sourceLabel(source) {
  return source === 'retraction-watch' ? 'Retraction Watch' : 'Publisher';
}

function renderPaper(paper) {
  const info = STATUS_INFO[paper.status];
  els['result-status'].innerHTML = badge(paper.status);
  els['result-title'].textContent = paper.title;
  els['result-meta'].textContent = [paper.journal, paper.publisher, paper.year, `DOI ${paper.doi}`].filter(Boolean).join(' · ');
  els['result-verdict'].textContent = info.verdict;
  els['result-detail'].textContent = info.detail;
  els['result-link'].href = paper.url || `https://doi.org/${paper.doi}`;
  els.result.hidden = false;

  if (paper.notices.length) {
    els['notice-list'].innerHTML = `<ul class="list">${paper.notices.map((n) => `
      <li>
        <div class="list-main">
          <div class="list-title">${escapeHtml(n.label)} · ${formatDate(n.date)}</div>
          <div class="list-sub">Source: ${sourceLabel(n.source)}${n.doi ? ` · notice DOI <code>${escapeHtml(n.doi)}</code>` : ''}</div>
        </div>
        ${n.doi ? `<a href="https://doi.org/${encodeURIComponent(n.doi)}" target="_blank" rel="noopener">Read notice</a>` : ''}
      </li>`).join('')}</ul>`;
    els.notices.hidden = false;
  }

  renderReferences(paper.referenceCheck);
}

function renderReferences(check) {
  if (check.error) {
    els['reference-summary'].textContent = check.error;
    els['reference-list'].innerHTML = '';
    els.references.hidden = false;
    return;
  }
  if (!check.checked) return;
  const flagged = check.flagged.length;
  els['reference-summary'].textContent = `${check.checked} cited works with DOIs checked`;
  els['reference-list'].innerHTML = flagged
    ? `<ul class="list">${check.flagged.map((r) => `
        <li>
          ${badge('retracted')}
          <div class="list-main">
            <a class="list-title" href="/check?doi=${encodeURIComponent(r.doi)}">${escapeHtml(r.title || r.doi)}</a>
            <div class="list-sub">${r.year ? `${escapeHtml(r.year)} · ` : ''}<code>${escapeHtml(r.doi)}</code></div>
          </div>
        </li>`).join('')}</ul>`
    : '<p>None of the checked cited works have a retraction notice.</p>';
  if (referenceChart) referenceChart.destroy();
  referenceChart = new Chart(els['reference-chart'], {
    type: 'doughnut',
    data: {
      labels: ['Retracted', 'No retraction found'],
      datasets: [{ data: [flagged, check.checked - flagged], backgroundColor: ['#c2362b', '#d5dbe6'], borderWidth: 0 }]
    },
    options: {
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: { legend: { display: true, position: 'bottom' } }
    }
  });
  els.references.hidden = false;
}

async function saveLookup(paper) {
  try {
    await api('/api/lookups', {
      method: 'POST',
      body: JSON.stringify({
        doi: paper.doi,
        title: paper.title,
        journal: paper.journal,
        status: paper.status,
        noticeCount: paper.notices.length,
        flaggedReferenceCount: paper.referenceCheck.flagged.length
      })
    });
    Toast.fire({ icon: 'success', title: 'Saved to recent checks' });
    loadRecentLookups(els['recent-list']);
  } catch (error) {
    Toast.fire({ icon: 'warning', title: `Not saved: ${error.message}` });
  }
}

async function checkDoi(doi) {
  hideSections();
  setBusy(true);
  try {
    currentPaper = await api(`/api/paper?doi=${encodeURIComponent(doi)}`);
    renderPaper(currentPaper);
    history.replaceState(null, '', `/check?doi=${encodeURIComponent(currentPaper.doi)}`);
    saveLookup(currentPaper);
  } catch (error) {
    els.placeholder.hidden = false;
    Swal.fire({ icon: 'error', title: 'We could not check that paper', text: error.message, confirmButtonColor: '#1f4fd1' });
  } finally {
    setBusy(false);
  }
}

async function searchTitle(query) {
  hideSections();
  setBusy(true);
  try {
    const { results } = await api(`/api/search?q=${encodeURIComponent(query)}`);
    els['search-count'].textContent = `${results.length} closest matches`;
    els['search-list'].innerHTML = results.length
      ? `<ul class="list">${results.map((r) => `
          <li>
            <button class="result-button" type="button" data-doi="${escapeHtml(r.doi)}">
              <div class="list-title">${escapeHtml(r.title)}</div>
              <div class="list-sub">${escapeHtml([r.journal, r.year].filter(Boolean).join(' · ') || r.doi)}</div>
            </button>
          </li>`).join('')}</ul>`
      : '<p class="empty">No papers matched that title. Try fewer words or paste the DOI.</p>';
    els['search-results'].hidden = false;
  } catch (error) {
    els.placeholder.hidden = false;
    Swal.fire({ icon: 'error', title: 'Search failed', text: error.message, confirmButtonColor: '#1f4fd1' });
  } finally {
    setBusy(false);
  }
}

function run(value) {
  const query = value.trim();
  if (!query) return;
  if (looksLikeDoi(query)) checkDoi(query);
  else if (query.length < 3) Swal.fire({ icon: 'info', title: 'Add a little more', text: 'Enter a DOI or at least 3 characters of a title.', confirmButtonColor: '#1f4fd1' });
  else searchTitle(query);
}

function explainStatus() {
  const rows = Object.entries(STATUS_INFO).map(([status, info]) => `
    <tr><td style="padding: 8px 12px 8px 0; text-align: left">${badge(status)}</td><td style="padding: 8px 0; text-align: left">${info.detail}</td></tr>`).join('');
  Swal.fire({
    title: 'What each status means',
    html: `<table style="border-collapse: collapse; font-size: 0.95rem">${rows}</table>`,
    width: 640,
    confirmButtonText: 'Got it',
    confirmButtonColor: '#1f4fd1'
  });
}

document.addEventListener('DOMContentLoaded', () => {
  cacheElements();
  els['check-form'].addEventListener('submit', (event) => {
    event.preventDefault();
    run(els['check-q'].value);
  });
  els['search-list'].addEventListener('click', (event) => {
    const button = event.target.closest('[data-doi]');
    if (!button) return;
    els['check-q'].value = button.dataset.doi;
    checkDoi(button.dataset.doi);
  });
  els['explain-status'].addEventListener('click', explainStatus);

  const params = new URLSearchParams(location.search);
  const initial = params.get('doi') || params.get('q');
  if (initial) {
    els['check-q'].value = initial;
    run(initial);
  }
  loadRecentLookups(els['recent-list']);
});
