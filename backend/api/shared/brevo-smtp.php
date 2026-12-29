<?php

function api_brevo_smtp_response($socket, array $expectedCodes): string
{
    $response = '';
    do {
        $line = fgets($socket, 2048);
        if ($line === false) {
            throw new RuntimeException('Brevo SMTP connection ended unexpectedly.');
        }
        $response .= $line;
    } while (isset($line[3]) && $line[3] === '-');

    $code = (int) substr($line, 0, 3);
    if (!in_array($code, $expectedCodes, true)) {
        throw new RuntimeException('Brevo SMTP returned an unexpected response: ' . trim($response));
    }

    return $response;
}

function api_brevo_smtp_command($socket, string $command, array $expectedCodes): string
{
    if (fwrite($socket, $command . "\r\n") === false) {
        throw new RuntimeException('Could not write to the Brevo SMTP connection.');
    }

    return api_brevo_smtp_response($socket, $expectedCodes);
}

function api_send_brevo_email(string $recipient, string $subject, string $message, ?string $htmlMessage = null): void
{
    $configPath = getenv('TP_BREVO_SMTP_CONFIG');
    $sender = getenv('TP_PASSWORD_RESET_FROM_EMAIL');
    if (!is_string($configPath) || $configPath === '' ||
        !is_string($sender) || !filter_var($sender, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException('Brevo SMTP configuration is missing.');
    }

    $config = @parse_ini_file($configPath, true, INI_SCANNER_RAW);
    $smtp = is_array($config) ? ($config['sendmail'] ?? null) : null;
    if (!is_array($smtp) ||
        ($smtp['smtp_server'] ?? '') !== 'smtp-relay.brevo.com' ||
        ($smtp['smtp_port'] ?? '') !== '587' ||
        ($smtp['auth_username'] ?? '') === '' ||
        ($smtp['auth_password'] ?? '') === '') {
        throw new RuntimeException('Brevo SMTP relay settings are incomplete.');
    }

    $host = 'smtp-relay.brevo.com';
    $context = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'peer_name' => $host,
        ],
    ]);
    $ipv4Addresses = gethostbynamel($host);
    if ($ipv4Addresses === false || $ipv4Addresses === []) {
        throw new RuntimeException('Could not resolve an IPv4 address for Brevo SMTP.');
    }

    $socket = false;
    $errorNumber = 0;
    $errorMessage = 'No Brevo SMTP IPv4 address could be reached.';
    foreach ($ipv4Addresses as $ipv4Address) {
        if (filter_var($ipv4Address, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) === false) {
            continue;
        }

        $socket = @stream_socket_client(
            'tcp://' . $ipv4Address . ':587',
            $errorNumber,
            $errorMessage,
            15,
            STREAM_CLIENT_CONNECT,
            $context
        );
        if ($socket !== false) {
            break;
        }
    }
    if ($socket === false) {
        throw new RuntimeException('Could not connect to Brevo SMTP: ' . $errorMessage . ' (' . $errorNumber . ').');
    }

    stream_set_timeout($socket, 15);
    try {
        api_brevo_smtp_response($socket, [220]);
        api_brevo_smtp_command($socket, 'EHLO trogons-perch.local', [250]);
        api_brevo_smtp_command($socket, 'STARTTLS', [220]);
        $cryptoEnabled = stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
        if ($cryptoEnabled !== true) {
            throw new RuntimeException('TLS handshake with Brevo SMTP failed.');
        }

        api_brevo_smtp_command($socket, 'EHLO trogons-perch.local', [250]);
        api_brevo_smtp_command($socket, 'AUTH LOGIN', [334]);
        api_brevo_smtp_command($socket, base64_encode($smtp['auth_username']), [334]);
        api_brevo_smtp_command($socket, base64_encode($smtp['auth_password']), [235]);
        api_brevo_smtp_command($socket, 'MAIL FROM:<' . $sender . '>', [250]);
        api_brevo_smtp_command($socket, 'RCPT TO:<' . $recipient . '>', [250, 251]);
        api_brevo_smtp_command($socket, 'DATA', [354]);

        $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
        $headers = [
            'From: Trogon\'s Perch <' . $sender . '>',
            'To: <' . $recipient . '>',
            'Subject: ' . $encodedSubject,
            'MIME-Version: 1.0',
        ];
        if ($htmlMessage === null) {
            $headers[] = 'Content-Type: text/plain; charset=UTF-8';
            $headers[] = 'Content-Transfer-Encoding: 8bit';
            $bodyLines = preg_split('/\r\n|\r|\n/', $message);
            $bodyLines = array_map(
                static fn (string $line): string => str_starts_with($line, '.') ? '.' . $line : $line,
                $bodyLines
            );
            $body = implode("\r\n", $bodyLines);
        } else {
            $boundary = '=_TrogonsPerch_' . bin2hex(random_bytes(16));
            $headers[] = 'Content-Type: multipart/alternative; boundary="' . $boundary . '"';
            $body = '--' . $boundary . "\r\n"
                . "Content-Type: text/plain; charset=UTF-8\r\n"
                . "Content-Transfer-Encoding: base64\r\n\r\n"
                . chunk_split(base64_encode($message), 76, "\r\n")
                . '--' . $boundary . "\r\n"
                . "Content-Type: text/html; charset=UTF-8\r\n"
                . "Content-Transfer-Encoding: base64\r\n\r\n"
                . chunk_split(base64_encode($htmlMessage), 76, "\r\n")
                . '--' . $boundary . "--\r\n";
        }
        $mailData = implode("\r\n", $headers) . "\r\n\r\n" . $body . "\r\n.\r\n";
        if (fwrite($socket, $mailData) === false) {
            throw new RuntimeException('Could not submit the email to Brevo SMTP.');
        }
        api_brevo_smtp_response($socket, [250]);
        api_brevo_smtp_command($socket, 'QUIT', [221]);
    } finally {
        fclose($socket);
    }
}
