export async function request(body) {
  const response = await fetch('/api/account', body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : {});
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Accounts are temporarily unavailable. Try again later.');
  }
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}
