import api from '../services/api';

export const downloadMasterFile = async (
  format: 'excel' | 'csv' | 'pdf',
  params?: Record<string, any>,
  onProgress?: (progress: boolean) => void
): Promise<void> => {
  if (onProgress) onProgress(true);
  try {
    const token = localStorage.getItem('cs_access_token');
    const endpoint = `/reports/master-export/${format}`;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const defaultFilename =
      format === 'excel'
        ? `CodesSeven_Master_CRM_${timestamp}.xlsx`
        : format === 'csv'
        ? `CodesSeven_Master_CRM_Data_${timestamp}.csv`
        : `CodesSeven_Master_Executive_Report_${timestamp}.pdf`;

    // Filter out undefined, empty, or ALL params
    const cleanParams: Record<string, any> = {};
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== '' && val !== 'ALL') {
          cleanParams[key] = val;
        }
      });
    }
    if (token) cleanParams.token = token;

    const response = await api.get(endpoint, {
      responseType: 'blob',
      params: cleanParams,
    });

    let filename = defaultFilename;
    const disposition = response.headers['content-disposition'];
    if (disposition && disposition.indexOf('filename=') !== -1) {
      const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
      if (match?.[1]) {
        filename = match[1].replace(/['"]/g, '');
      }
    }

    const contentType =
      format === 'excel'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/pdf';

    const blob = new Blob([response.data], { type: contentType });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  } catch (error: any) {
    console.error(`Master ${format.toUpperCase()} export failed:`, error);
    alert(`Failed to download Master ${format.toUpperCase()} export. Please try again.`);
    throw error;
  } finally {
    if (onProgress) onProgress(false);
  }
};

export const downloadEntityExport = async (
  endpoint: string,
  defaultFilename: string,
  format: 'xlsx' | 'csv' = 'xlsx',
  extraParams?: Record<string, any>
): Promise<void> => {
  try {
    const token = localStorage.getItem('cs_access_token');
    const cleanParams: Record<string, any> = { format, ...(token ? { token } : {}) };
    if (extraParams) {
      Object.entries(extraParams).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
          cleanParams[k] = v;
        }
      });
    }

    const response = await api.get(endpoint, {
      responseType: 'blob',
      params: cleanParams,
    });

    let filename = defaultFilename;
    const disposition = response.headers['content-disposition'];
    if (disposition && disposition.indexOf('filename=') !== -1) {
      const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
      if (match?.[1]) {
        filename = match[1].replace(/['"]/g, '');
      }
    }

    const blob = new Blob([response.data], {
      type:
        format === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  } catch (error: any) {
    console.error('Export download error:', error);
    alert('Failed to download export file.');
  }
};

/**
 * Authenticated PDF download using Axios + JWT interceptor (never opens unauthenticated tabs).
 */
export const downloadAuthenticatedPdf = async (
  endpoint: string,
  fallbackFilename: string,
  method: 'post' | 'get' = 'post'
): Promise<string> => {
  try {
    const response =
      method === 'get'
        ? await api.get(endpoint, {
            responseType: 'blob',
            headers: { Accept: 'application/pdf' },
          })
        : await api.post(
            endpoint,
            {},
            {
              responseType: 'blob',
              headers: { Accept: 'application/pdf' },
            }
          );

    const contentType = (response.headers?.['content-type'] || response.data?.type || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const text = await (response.data as Blob).text();
      let parsedMsg = 'Failed to download PDF';
      try {
        const parsed = JSON.parse(text);
        parsedMsg = parsed.message || parsedMsg;
      } catch {
        if (text) parsedMsg = text;
      }
      throw new Error(parsedMsg);
    }

    let filename = fallbackFilename;
    const disposition = response.headers?.['content-disposition'];
    if (disposition && disposition.indexOf('filename=') !== -1) {
      const match = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disposition);
      if (match?.[1]) {
        filename = match[1].replace(/['"]/g, '');
      }
    }

    const blob = new Blob([response.data], { type: 'application/pdf' });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);

    return filename;
  } catch (error: any) {
    let message = error?.message || 'Failed to download invoice PDF';
    if (error?.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const parsed = JSON.parse(text);
        if (parsed?.message) message = parsed.message;
      } catch {
        // Ignore parse error; fallback to status message
      }
    } else if (error?.response?.data?.message) {
      message = error.response.data.message;
    }
    throw new Error(message);
  }
};

/**
 * Fetch an authenticated PDF Blob and open it in a print-ready preview tab.
 */
export const printAuthenticatedPdf = async (endpoint: string): Promise<void> => {
  const response = await api.post(
    endpoint,
    {},
    { responseType: 'blob', headers: { Accept: 'application/pdf' } }
  );
  const blob = new Blob([response.data], { type: 'application/pdf' });
  const blobUrl = window.URL.createObjectURL(blob);
  const printWin = window.open(blobUrl, '_blank');
  if (printWin) {
    printWin.addEventListener('load', () => {
      try {
        printWin.focus();
        printWin.print();
      } catch {
        // Ignore cross-browser print focus restrictions
      }
    });
  }
  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
};
