(() => {
  const endpoint = '../../../backend/api/admin/backup-restore.php';
  const downloadButton = document.getElementById('backup-download-btn');
  const restoreForm = document.getElementById('backup-restore-form');
  const restoreButton = document.getElementById('backup-restore-btn');
  const backupFile = document.getElementById('backup-file');
  const state = document.getElementById('backup-restore-state');

  function setState(message, isError = false) {
    state.textContent = message;
    state.classList.toggle('is-error', isError);
  }

  async function readError(response) {
    try {
      const result = await response.json();
      return result.message || 'The backup operation could not be completed.';
    } catch {
      return 'The backup operation could not be completed.';
    }
  }

  downloadButton.addEventListener('click', async () => {
    downloadButton.disabled = true;
    downloadButton.textContent = 'Creating backup…';
    setState('Creating a complete database backup…');
    try {
      const response = await fetch(endpoint, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const filename = filenameMatch ? filenameMatch[1] : 'trogons-perch-backup.sql';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setState('Database backup downloaded successfully.');
    } catch (error) {
      setState(error.message, true);
      console.error('[Admin Database Backup]', error);
    } finally {
      downloadButton.disabled = false;
      downloadButton.textContent = 'Download backup';
    }
  });

  restoreForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!restoreForm.reportValidity()) return;
    if (!backupFile.files?.length) {
      setState('Choose a database backup file first.', true);
      return;
    }
    if (!window.confirm(
      'Restore this database backup? This replaces the current database and cannot be undone without another backup.'
    )) {
      return;
    }

    restoreButton.disabled = true;
    restoreButton.textContent = 'Restoring…';
    restoreForm.setAttribute('aria-busy', 'true');
    setState('Restoring the database. Do not close this page…');
    const toastId = window.TrogonsToast.show({
      type: 'progress',
      title: 'Restoring database…',
      message: 'Please keep this page open until the restore finishes.',
    });
    try {
      const formData = new FormData(restoreForm);
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          'X-CSRF-Token': sessionStorage.getItem('tp_csrf_token') || '',
        },
        body: formData,
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || 'The database could not be restored.');
      }
      setState(`${result.message} ${result.table_count} table(s) restored.`);
      window.TrogonsToast.update(toastId, {
        type: 'success',
        title: 'Database restored',
        message: result.message,
      });
      restoreForm.reset();
    } catch (error) {
      setState(error.message, true);
      window.TrogonsToast.update(toastId, {
        type: 'error',
        title: 'Restore failed',
        message: error.message,
      });
      console.error('[Admin Database Restore]', error);
    } finally {
      restoreButton.disabled = false;
      restoreButton.textContent = 'Restore database';
      restoreForm.setAttribute('aria-busy', 'false');
    }
  });
})();
