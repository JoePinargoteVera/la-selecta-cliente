import { HttpParams } from '@angular/common/http';

export function buildHttpParams(
  params?: Record<string, unknown>
): HttpParams {

  if (!params) {
    return new HttpParams();
  }

  let httpParams = new HttpParams();

  for (const [key, value] of Object.entries(params)) {

    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      continue;
    }

    httpParams = httpParams.set(key, String(value));
  }

  return httpParams;
}
