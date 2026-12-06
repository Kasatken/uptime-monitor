import { isIP } from 'node:net';
import tls from 'node:tls';

/** Opens a TLS connection only to read the certificate's expiry date. */
export function readCertificateExpiry(
  host: string,
  port: number,
  timeoutMs = 5_000,
): Promise<Date | null> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host,
        port,
        // SNI must not be an IP address
        servername: isIP(host) ? undefined : host,
        // We only want to read the certificate; validity is judged by the HTTP check itself
        rejectUnauthorized: false,
        timeout: timeoutMs,
      },
      () => {
        const certificate = socket.getPeerCertificate();
        socket.end();
        resolve(certificate?.valid_to ? new Date(certificate.valid_to) : null);
      },
    );
    socket.once('timeout', () => {
      socket.destroy();
      reject(new Error('TLS handshake timed out'));
    });
    socket.once('error', reject);
  });
}
