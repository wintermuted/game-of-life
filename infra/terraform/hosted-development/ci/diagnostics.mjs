const hints = new Map([
  ['400', 'Check the R2 S3 credential pair, account endpoint and request configuration.'],
  ['403', 'Check bucket-scoped R2 permissions and credential validity.'],
  ['404', 'Check the bucket and object path; this alone does not establish empty state.'],
  ['AccessDenied', 'Check R2 object read/write permissions for the existing state bucket.'],
  ['InvalidAccessKeyId', 'Use the R2 S3 Access Key ID, not a Cloudflare API token.'],
  [
    'SignatureDoesNotMatch',
    'Check the matching R2 secret key, endpoint and signing configuration.',
  ],
  ['InvalidToken', 'Check credential type and remove unintended temporary-session credentials.'],
  ['ExpiredToken', 'Replace expired credentials through the protected operator process.'],
  ['NoSuchBucket', 'Verify the existing state bucket belongs to the configured account endpoint.'],
  ['NoSuchKey', 'The object is absent; only the optional canonical-state read accepts this.'],
  [
    'PreconditionFailed',
    'An immutable object already exists; investigate rather than overwrite it.',
  ],
]);

export function r2Diagnostic(result) {
  if (result.error?.code === 'ENOENT') return 'AWS CLI executable unavailable.';
  const stderr = typeof result.stderr === 'string' ? result.stderr : '';
  const code = /An error occurred \(([A-Za-z0-9]+)\) when calling/.exec(stderr)?.[1];
  if (hints.has(code)) return `R2 error ${code}. ${hints.get(code)}`;
  if (stderr.includes('Could not connect to the endpoint URL'))
    return 'R2 endpoint connection failed. Check endpoint, DNS and network access.';
  if (stderr.includes('SSL validation failed'))
    return 'R2 TLS validation failed. Check system trust and network interception; never disable TLS.';
  if (stderr.includes('Unable to locate credentials'))
    return 'AWS CLI could not locate credentials. Check protected CI environment inputs.';
  return 'Unclassified AWS CLI failure. Inspect through a protected operator path.';
}
