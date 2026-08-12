/* ===================================================================
 * TabMetrics — Onboarding Controller
 * =================================================================== */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
  let currentStep = 1;

  function showStep(step) {
    document.querySelectorAll('.ob-step').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.ob-dot').forEach(d => d.classList.remove('active'));

    const stepEl = document.getElementById(`step-${step}`);
    const dotEl = document.querySelector(`.ob-dot[data-step="${step}"]`);

    if (stepEl) stepEl.classList.add('active');
    if (dotEl) dotEl.classList.add('active');

    currentStep = step;
  }

  /* Navigation */
  document.getElementById('btn-next-1').addEventListener('click', () => showStep(2));
  document.getElementById('btn-next-2').addEventListener('click', () => showStep(3));
  document.getElementById('btn-finish').addEventListener('click', () => {
    window.close();
  });

  /* Dot navigation */
  document.querySelectorAll('.ob-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      const step = parseInt(dot.dataset.step);
      if (step) showStep(step);
    });
  });

  /* Keyboard navigation */
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'Enter') {
      if (currentStep < 3) showStep(currentStep + 1);
      else window.close();
    } else if (e.key === 'ArrowLeft') {
      if (currentStep > 1) showStep(currentStep - 1);
    }
  });
});
