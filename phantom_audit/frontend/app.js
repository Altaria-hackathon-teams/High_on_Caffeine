'use strict';

/* ── Config ─────────────────────────────────────────────── */
const API = 'http://localhost:8000';

/* ── State ──────────────────────────────────────────────── */
let currentScanResults   = null;
let currentContractCode  = null;
let currentGate          = null;   // decision_gate from last scan
let currentExploitStories = [];    // exploit stories from last scan
let currentCertResult    = null;   // cert result for PDF

/* ── Demo contract (DAO reentrancy) ─────────────────────── */
const DEMO_CONTRACT = `// WARNING: Intentionally vulnerable for demonstration.
// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.0;

/**
 * @title VulnerableDAO
 * @notice Classic reentrancy — the pattern behind the 2016 DAO hack ($60M drained).
 */
contract VulnerableDAO {
    mapping(address => uint256) public balances;

    function deposit() external payable {
        balances[msg.sender] += msg.value;
    }

    // BUG: external call happens BEFORE balance update
    function withdraw() external {
        uint256 amount = balances[msg.sender];
        require(amount > 0, "Nothing to withdraw");

        // Attacker's receive() can re-enter withdraw() here
        (bool success, ) = msg.sender.call{value: amount}("");
        require(success, "Transfer failed");

        // Too late — attacker already drained the vault
        balances[msg.sender] = 0;
    }

    function totalBalance() external view returns (uint256) {
        return address(this).balance;
    }
}`;

/* ── DOM refs ───────────────────────────────────────────── */
const $ = id => document.getElementById(id);

const contractInput    = $('contract-input');
const btnScan          = $('btn-scan');
const btnDemo          = $('btn-demo');
const btnCertify       = $('btn-certify');
const btnDownloadPdf   = $('btn-download-pdf');
const btnCopyHash      = $('btn-copy-hash');
const scanLoading      = $('scan-loading');
const scanError        = $('scan-error');
const resultsPanel     = $('results-panel');
const certPanel        = $('cert-panel');
const certLoading      = $('cert-loading');
const certError        = $('cert-error');
const certResult       = $('cert-result');
const certExisting     = $('cert-existing');
const blockchainBanner = $('blockchain-banner');
const lineCount        = $('line-count');

/* ── Helpers ────────────────────────────────────────────── */
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden');    }
function showError(el, msg) { el.textContent = msg; show(el); }

function sevColor(cat) {
  const map = { CRITICAL: 'risk-red', HIGH: 'risk-orange', MEDIUM: 'risk-yellow', LOW: '', INFO: '' };
  return map[cat] || '';
}

function riskClass(score) {
  if (score <= 30) return 'risk-green';
  if (score <= 60) return 'risk-yellow';
  if (score <= 80) return 'risk-orange';
  return 'risk-red';
}

function riskBarColor(score) {
  if (score <= 30) return '#06D6A0';
  if (score <= 60) return '#FFD166';
  if (score <= 80) return '#F4A261';
  return '#EF233C';
}

function formatTs(iso) { return new Date(iso).toLocaleString(); }

function truncateHash(hash, chars = 18) {
  if (!hash) return '';
  return hash.slice(0, chars) + '…' + hash.slice(-6);
}

function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ── Line counter ───────────────────────────────────────── */
function updateLineCount() {
  const lines = contractInput.value.split('\n').length;
  lineCount.textContent = `${lines} lines`;
}
contractInput.addEventListener('input', updateLineCount);

/* ── Health check ───────────────────────────────────────── */
async function checkHealth() {
  try {
    const res  = await fetch(`${API}/health`);
    const data = await res.json();
    blockchainBanner.textContent = data.blockchain_connected
      ? '⬡  Ethereum Sepolia connected — blockchain certificates available'
      : '⚠  Blockchain not connected — AI scanning still available';
    blockchainBanner.className = data.blockchain_connected
      ? 'connected w-full text-center text-sm py-2 px-4 font-medium'
      : 'disconnected w-full text-center text-sm py-2 px-4 font-medium';
    show(blockchainBanner);
  } catch {
    blockchainBanner.textContent = '⚠  Backend not connected — start: cd backend && uvicorn main:app --port 8000';
    blockchainBanner.className = 'disconnected w-full text-center text-sm py-2 px-4 font-medium';
    show(blockchainBanner);
  }
}

/* ── Load demo ──────────────────────────────────────────── */
function loadDemo() {
  contractInput.value = DEMO_CONTRACT;
  updateLineCount();
  contractInput.focus();
  contractInput.scrollTop = 0;
}

/* ── Render tool info bar ───────────────────────────────── */
function renderToolBar(toolsUsed, toolErrors) {
  const container = $('tools-bar');
  if (!container) return;
  const used = (toolsUsed || []).map(t =>
    `<span class="pill pill-green">✓ ${escHtml(t)}</span>`
  ).join('');
  const errors = Object.entries(toolErrors || {}).map(([t, msg]) =>
    `<span class="pill pill-warn" title="${escHtml(msg)}">⚠ ${escHtml(t)} unavailable</span>`
  ).join('');
  container.innerHTML = used + errors;
}

/* ── Render decision gate ───────────────────────────────── */
function renderGate(gate) {
  const box = $('gate-box');
  if (!box) return;
  if (!gate) { hide(box); return; }
  show(box);
  if (gate.can_certify) {
    box.className = 'gate-box gate-pass';
    box.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      <span>${escHtml(gate.gate_reason)}</span>`;
  } else {
    box.className = 'gate-box gate-fail';
    box.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
      <span>${escHtml(gate.gate_reason)}</span>`;
  }
}

/* ── Render results ─────────────────────────────────────── */
function renderResults(data) {
  const sr      = data.scan_results;
  const stories = data.exploit_stories || [];
  const gate    = data.decision_gate   || null;

  currentScanResults    = sr;
  currentGate           = gate;
  currentExploitStories = stories;
  currentCertResult     = null;  // reset on new scan

  // ── Risk score
  const score  = sr.overall_risk_score ?? 0;
  const riskEl = $('risk-score-value');
  riskEl.textContent = score;
  riskEl.className   = 'risk-score-number ' + riskClass(score);

  $('risk-bar-fill').style.width      = score + '%';
  $('risk-bar-fill').style.background = riskBarColor(score);

  // ── Timestamp
  $('scan-timestamp').textContent = formatTs(data.scan_timestamp);

  // ── Deploy badge
  const badge = $('deploy-badge');
  badge.textContent = sr.is_safe_to_deploy ? '✓ Safe to Deploy' : '✗ NOT Safe to Deploy';
  badge.className   = 'deploy-badge ' + (sr.is_safe_to_deploy ? 'safe' : 'unsafe');

  // ── Executive summary
  $('executive-summary').textContent = sr.executive_summary || '';

  // ── Severity counts
  const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };
  (sr.vulnerabilities || []).forEach(v => { counts[v.category] = (counts[v.category] || 0) + 1; });
  $('severity-counts').innerHTML = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([cat, n]) => `<span class="sev-badge sev-${cat}">${n} ${cat}</span>`)
    .join('');

  // ── Tools used bar
  renderToolBar(data.tools_used, data.tool_errors);

  // ── Decision gate
  renderGate(gate);

  // ── Certify button state
  if (gate && gate.can_certify) {
    btnCertify.disabled = false;
    btnCertify.title    = 'Contract is clean — issue blockchain certificate';
  } else {
    btnCertify.disabled = true;
    btnCertify.title    = gate ? gate.gate_reason : 'Scan first';
  }

  // ── Story lookup map
  const storyMap = {};
  stories.forEach(s => {
    const key = (s.vulnerability?.name || '') + (s.vulnerability?.category || '');
    storyMap[key] = s.story;
  });

  // ── Vulnerability cards
  const list = $('vuln-list');
  list.innerHTML = '';

  if (!sr.vulnerabilities || sr.vulnerabilities.length === 0) {
    list.innerHTML = `<div class="card text-center py-8">
      <div style="font-size:2.5rem;margin-bottom:12px;">🛡️</div>
      <div class="text-white font-semibold text-lg">No vulnerabilities found</div>
      <div class="text-gray-400 text-sm mt-2">This contract appears to be structurally sound.</div>
    </div>`;
  } else {
    sr.vulnerabilities.forEach((v, idx) => {
      const key       = v.name + v.category;
      const story     = storyMap[key] || null;
      const cardId    = `vuln-${idx}`;
      const bodyId    = `vuln-body-${idx}`;
      const chevronId = `vuln-chev-${idx}`;
      const linesText = v.line_numbers?.length ? `Lines ${v.line_numbers.join(', ')}` : '';
      const toolBadge = v.tool
        ? `<span class="pill pill-tool">${escHtml(v.tool)}</span>`
        : '';

      const card = document.createElement('div');
      card.className = 'vuln-card';
      card.innerHTML = `
        <div class="vuln-card-header" id="${cardId}" role="button" tabindex="0" aria-expanded="false">
          <span class="sev-badge sev-${v.category}">${v.category}</span>
          ${toolBadge}
          <span class="vuln-name">${escHtml(v.name)}</span>
          <span class="vuln-lines">${escHtml(linesText)}</span>
          <svg id="${chevronId}" class="vuln-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
        <div class="vuln-body" id="${bodyId}">
          <p class="vuln-desc">${escHtml(v.description)}</p>
          <div class="vuln-impact"><strong>Impact:</strong> ${escHtml(v.impact)}</div>
          ${v.vulnerable_code ? `
            <div class="vuln-code-label">Vulnerable Code</div>
            <pre class="vuln-code">${escHtml(v.vulnerable_code)}</pre>
          ` : ''}
          ${story ? `
            <div class="story-label" style="margin-top:20px">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9b6dff" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
              Exploit Story (AI Narrative)
            </div>
            <div class="story-box">${escHtml(story)}</div>
          ` : ''}
        </div>
      `;
      list.appendChild(card);

      const header = card.querySelector(`#${cardId}`);
      const body   = card.querySelector(`#${bodyId}`);
      const chev   = card.querySelector(`#${chevronId}`);

      function toggle() {
        const isOpen = body.classList.contains('open');
        body.classList.toggle('open', !isOpen);
        chev.classList.toggle('open', !isOpen);
        header.setAttribute('aria-expanded', String(!isOpen));
      }

      header.addEventListener('click', toggle);
      header.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      });
    });
  }

  show(resultsPanel);
  show(certPanel);
  // Show PDF download button
  btnDownloadPdf.style.display = 'inline-flex';
  resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ── Scan ───────────────────────────────────────────────── */
async function scanContract() {
  const code = contractInput.value.trim();
  if (!code) { showError(scanError, 'Please paste a Solidity contract before scanning.'); return; }

  currentContractCode = code;
  currentScanResults  = null;
  currentGate         = null;

  hide(scanError);
  hide(resultsPanel);
  hide(certPanel);
  hide(certResult);
  hide(certExisting);
  hide(certError);
  show(scanLoading);
  btnScan.disabled = true;

  try {
    const res  = await fetch(`${API}/scan`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ contract_code: code }),
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.detail || 'Scan failed');
    if (data.scan_results?.error) throw new Error(data.scan_results.error);

    renderResults(data);
  } catch (err) {
    showError(scanError, `Scan failed: ${err.message}`);
  } finally {
    hide(scanLoading);
    btnScan.disabled = false;
  }
}

/* ── Certify ────────────────────────────────────────────── */
async function certify() {
  if (!currentContractCode || !currentScanResults) {
    showError(certError, 'Please scan a contract first.');
    return;
  }
  if (currentGate && !currentGate.can_certify) {
    showError(certError, currentGate.gate_reason);
    return;
  }

  hide(certError);
  hide(certResult);
  hide(certExisting);
  show(certLoading);
  btnCertify.disabled = true;

  try {
    const res  = await fetch(`${API}/certify`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        contract_code: currentContractCode,
        scan_results:  currentScanResults,
      }),
    });
    const data = await res.json();

    if (!res.ok)      throw new Error(data.detail || 'Certification failed');
    if (!data.success) throw new Error(data.error  || 'Certification failed');

    if (data.already_exists) {
      show(certExisting);
    } else {
      const fullHash = data.contract_hash || '';
      $('cert-hash').textContent = truncateHash(fullHash);
      $('cert-hash').title       = fullHash;

      const txHash = data.tx_hash || '';
      const txLink = $('cert-tx-link');
      txLink.textContent = truncateHash(txHash, 20);
      txLink.href        = data.sepolia_url || '#';
      txLink.title       = txHash;

      $('cert-risk').textContent      = `${data.risk_score} / 100`;
      $('cert-timestamp').textContent = data.timestamp
        ? new Date(data.timestamp * 1000).toLocaleString() : '—';

      btnCopyHash.onclick = () => {
        navigator.clipboard.writeText(fullHash).then(() => {
          btnCopyHash.title = 'Copied!';
          setTimeout(() => { btnCopyHash.title = 'Copy hash'; }, 2000);
        });
      };

      show(certResult);
      currentCertResult = data;  // save for PDF
    }
  } catch (err) {
    showError(certError, `Certification failed: ${err.message}`);
  } finally {
    hide(certLoading);
    btnCertify.disabled = (currentGate && !currentGate.can_certify);
  }
}

/* ── Download PDF ────────────────────────────────────────── */
async function downloadPdf() {
  if (!currentContractCode || !currentScanResults) {
    alert('Please scan a contract first.');
    return;
  }

  btnDownloadPdf.disabled = true;
  btnDownloadPdf.textContent = '⏳ Generating PDF...';

  try {
    const res = await fetch(`${API}/report`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contract_code:   currentContractCode,
        scan_results:    currentScanResults,
        exploit_stories: currentExploitStories,
        cert_result:     currentCertResult,
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || 'PDF generation failed');
    }

    // Trigger browser download
    const blob = await res.blob();
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = 'phantom_audit_report.pdf';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (err) {
    alert(`PDF failed: ${err.message}`);
  } finally {
    btnDownloadPdf.disabled = false;
    btnDownloadPdf.innerHTML = `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
      Download PDF Report`;
  }
}

/* ── Wire up events ─────────────────────────────────────── */
btnScan.addEventListener('click', scanContract);
btnDemo.addEventListener('click', loadDemo);
btnCertify.addEventListener('click', certify);
btnDownloadPdf.addEventListener('click', downloadPdf);

/* ── Init ───────────────────────────────────────────────── */
checkHealth();
updateLineCount();
