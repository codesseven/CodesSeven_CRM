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
