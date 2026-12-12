/**
 * Email template system for WhatsApp Automation
 * All email templates should be defined here for maintainability
 */

import { env } from "../../config";

export interface MessageFailureData {
    type: 'contact' | 'group' | 'api';
    recipient: string;
    error: string;
    timestamp: string;
    campaignId?: string;
}

export interface AuthFailureData {
    reason: string;
    timestamp: string;
    attemptedAction: string;
}

export interface AuthSuccessData {
    phoneNumber: string;
    name: string;
    platform: string;
    timestamp: string;
}

export interface DisconnectionData {
    reason: string;
    timestamp: string;
    phoneNumber?: string;
}

/**
 * Helper function to generate logo HTML if logo URL is configured
 */
const getLogoHtml = (): string => {
    if (env.mailLogoUrl) {
        return `<img src="${env.mailLogoUrl}" alt="Logo" class="header-logo" />`;
    }
    return '';
};

/**
 * Base email template with consistent styling
 */
const baseTemplate = (content: string): string => `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>WhatsApp Automation Alert</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: #f5f5f5;
            padding: 20px;
            line-height: 1.6;
        }
        .container {
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
            border-radius: 12px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            overflow: hidden;
        }
        .header {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: #ffffff;
            padding: 30px;
            text-align: center;
        }
        .header-logo {
            max-width: 120px;
            height: auto;
            margin-bottom: 16px;
            border-radius: 8px;
        }
        .header h1 {
            font-size: 24px;
            font-weight: 600;
            margin-bottom: 8px;
        }
        .header p {
            font-size: 14px;
            opacity: 0.9;
        }
        .content {
            padding: 30px;
        }
        .alert-box {
            background-color: #fef2f2;
            border-left: 4px solid #ef4444;
            padding: 16px;
            border-radius: 8px;
            margin-bottom: 24px;
        }
        .alert-box h2 {
            color: #dc2626;
            font-size: 18px;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .info-section {
            background-color: #f9fafb;
            border-radius: 8px;
            padding: 20px;
            margin-bottom: 20px;
        }
        .info-row {
            display: flex;
            padding: 12px 0;
            border-bottom: 1px solid #e5e7eb;
        }
        .info-row:last-child {
            border-bottom: none;
        }
        .info-label {
            font-weight: 600;
            color: #374151;
            min-width: 120px;
            font-size: 14px;
        }
        .info-value {
            color: #6b7280;
            font-size: 14px;
            word-break: break-word;
        }
        .error-box {
            background-color: #fef2f2;
            border: 1px solid #fee2e2;
            border-radius: 8px;
            padding: 16px;
            margin-top: 20px;
        }
        .error-box h3 {
            color: #991b1b;
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 8px;
        }
        .error-box pre {
            background-color: #ffffff;
            padding: 12px;
            border-radius: 6px;
            font-size: 12px;
            color: #dc2626;
            overflow-x: auto;
            white-space: pre-wrap;
            word-wrap: break-word;
        }
        .footer {
            background-color: #f9fafb;
            padding: 20px 30px;
            text-align: center;
            font-size: 12px;
            color: #6b7280;
            border-top: 1px solid #e5e7eb;
        }
        .footer p {
            margin-bottom: 8px;
        }
        .badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 12px;
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
        }
        .badge-error {
            background-color: #fee2e2;
            color: #991b1b;
        }
        .badge-warning {
            background-color: #fef3c7;
            color: #92400e;
        }
        .badge-info {
            background-color: #dbeafe;
            color: #1e40af;
        }
    </style>
</head>
<body>
    ${content}
</body>
</html>
`;

/**
 * Template for message sending failure alerts
 */
export const messageFailureTemplate = (data: MessageFailureData): string => {
    const typeLabels = {
        contact: 'Contact Message',
        group: 'Group Message',
        api: 'API Message'
    };

    const content = `
    <div class="container">
        <div class="header">
            ${getLogoHtml()}
            <h1>⚠️ Message Delivery Failure</h1>
            <p>WhatsApp Automation System Alert</p>
        </div>
        
        <div class="content">
            <div class="alert-box">
                <h2>
                    <span>❌</span>
                    Failed to Send ${typeLabels[data.type]}
                </h2>
                <p style="color: #dc2626; font-size: 14px;">
                    The system was unable to send a WhatsApp message and also failed to deliver the notification to the configured log groups.
                </p>
            </div>

            <div class="info-section">
                <div class="info-row">
                    <div class="info-label">Message Type:</div>
                    <div class="info-value">
                        <span class="badge ${data.type === 'api' ? 'badge-info' : 'badge-warning'}">
                            ${typeLabels[data.type]}
                        </span>
                    </div>
                </div>
                
                <div class="info-row">
                    <div class="info-label">Recipient:</div>
                    <div class="info-value"><strong>${data.recipient}</strong></div>
                </div>

                ${data.campaignId ? `
                <div class="info-row">
                    <div class="info-label">Campaign ID:</div>
                    <div class="info-value"><code style="background: #f3f4f6; padding: 2px 6px; border-radius: 4px; font-size: 12px;">${data.campaignId}</code></div>
                </div>
                ` : ''}

                <div class="info-row">
                    <div class="info-label">Timestamp:</div>
                    <div class="info-value">${data.timestamp}</div>
                </div>

                <div class="info-row">
                    <div class="info-label">Notification:</div>
                    <div class="info-value">
                        <span class="badge badge-error">Log Groups Failed</span>
                    </div>
                </div>
            </div>

            <div class="error-box">
                <h3>Error Details</h3>
                <pre>${data.error}</pre>
            </div>

            <div style="margin-top: 24px; padding: 16px; background: #f0f9ff; border-radius: 8px; border-left: 4px solid #0ea5e9;">
                <p style="font-size: 14px; color: #0c4a6e; margin: 0;">
                    <strong>📋 Action Required:</strong> This is a fallback notification sent via email. 
                    Please check your WhatsApp log groups configuration and verify the WhatsApp client status.
                </p>
            </div>
        </div>

        <div class="footer">
            <p><strong>WhatsApp Automation System</strong></p>
            <p>This is an automated alert from your message delivery system.</p>
            <p style="margin-top: 12px; opacity: 0.7;">
                If you continue to receive these alerts, please check your system configuration.
            </p>
        </div>
    </div>
    `;

    return baseTemplate(content);
};

/**
 * Template for authentication failure alerts
 */
export const authFailureTemplate = (data: AuthFailureData): string => {
    const content = `
    <div class="container">
        <div class="header">
            ${getLogoHtml()}
            <h1>🔒 Authentication Failure</h1>
            <p>WhatsApp Automation System Alert</p>
        </div>
        
        <div class="content">
            <div class="alert-box">
                <h2>
                    <span>⚠️</span>
                    WhatsApp Authentication Failed
                </h2>
                <p style="color: #dc2626; font-size: 14px;">
                    The WhatsApp client failed to authenticate. The session has been cleared and the system is attempting to restart.
                </p>
            </div>

            <div class="info-section">
                <div class="info-row">
                    <div class="info-label">Status:</div>
                    <div class="info-value">
                        <span class="badge badge-error">Authentication Failed</span>
                    </div>
                </div>
                
                <div class="info-row">
                    <div class="info-label">Reason:</div>
                    <div class="info-value"><strong>${data.reason}</strong></div>
                </div>

                <div class="info-row">
                    <div class="info-label">Action Taken:</div>
                    <div class="info-value">${data.attemptedAction}</div>
                </div>

                <div class="info-row">
                    <div class="info-label">Timestamp:</div>
                    <div class="info-value">${data.timestamp}</div>
                </div>
            </div>

            <div style="margin-top: 24px; padding: 16px; background: #fffbeb; border-radius: 8px; border-left: 4px solid #f59e0b;">
                <p style="font-size: 14px; color: #92400e; margin: 0;">
                    <strong>⚡ Next Steps:</strong> Please scan the QR code to re-authenticate your WhatsApp account. 
                    Access the QR code through your dashboard or check the system logs.
                </p>
            </div>
        </div>

        <div class="footer">
            <p><strong>WhatsApp Automation System</strong></p>
            <p>This is an automated security alert from your message delivery system.</p>
            <p style="margin-top: 12px; opacity: 0.7;">
                Authentication failures may occur due to session expiration or manual logout.
            </p>
        </div>
    </div>
    `;

    return baseTemplate(content);
};

/**
 * Template for successful authentication
 */
export const authSuccessTemplate = (data: AuthSuccessData): string => {
    const content = `
    <div class="container">
        <div class="header" style="background: linear-gradient(135deg, #10b981 0%, #059669 100%);">
            ${getLogoHtml()}
            <h1>✅ Successfully Authenticated</h1>
            <p>WhatsApp Automation System</p>
        </div>
        
        <div class="content">
            <div style="background-color: #f0fdf4; border-left: 4px solid #10b981; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
                <h2 style="color: #065f46; font-size: 18px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                    <span>✅</span>
                    WhatsApp Connected Successfully
                </h2>
                <p style="color: #065f46; font-size: 14px; margin: 0;">
                    Your WhatsApp automation system is now online and ready to process messages!
                </p>
            </div>

            <div class="info-section">
                <div class="info-row">
                    <div class="info-label">Status:</div>
                    <div class="info-value">
                        <span class="badge" style="background-color: #d1fae5; color: #065f46;">CONNECTED</span>
                    </div>
                </div>
                
                <div class="info-row">
                    <div class="info-label">Phone Number:</div>
                    <div class="info-value"><strong>${data.phoneNumber}</strong></div>
                </div>

                <div class="info-row">
                    <div class="info-label">Account Name:</div>
                    <div class="info-value">${data.name}</div>
                </div>

                <div class="info-row">
                    <div class="info-label">Platform:</div>
                    <div class="info-value">${data.platform}</div>
                </div>

                <div class="info-row">
                    <div class="info-label">Connected At:</div>
                    <div class="info-value">${data.timestamp}</div>
                </div>
            </div>

            <div style="margin-top: 24px; padding: 16px; background: #f0f9ff; border-radius: 8px; border-left: 4px solid #0ea5e9;">
                <p style="font-size: 14px; color: #0c4a6e; margin: 0;">
                    <strong>🚀 System Ready:</strong> Your automation bot is now active and will begin processing campaigns and API messages according to your configured schedule.
                </p>
            </div>
        </div>

        <div class="footer">
            <p><strong>WhatsApp Automation System</strong></p>
            <p>Your account has been verified and the system is operational.</p>
            <p style="margin-top: 12px; opacity: 0.7;">
                You'll receive notifications for any important system events.
            </p>
        </div>
    </div>
    `;

    return baseTemplate(content);
};

/**
 * Template for disconnection alerts
 */
export const disconnectionTemplate = (data: DisconnectionData): string => {
    const content = `
    <div class="container">
        <div class="header" style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);">
            ${getLogoHtml()}
            <h1>⚠️ WhatsApp Disconnected</h1>
            <p>WhatsApp Automation System Alert</p>
        </div>
        
        <div class="content">
            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 16px; border-radius: 8px; margin-bottom: 24px;">
                <h2 style="color: #92400e; font-size: 18px; margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                    <span>⚠️</span>
                    Connection Lost
                </h2>
                <p style="color: #92400e; font-size: 14px; margin: 0;">
                    The WhatsApp client has been disconnected. The system is cleaning up the session and will attempt to restart automatically.
                </p>
            </div>

            <div class="info-section">
                <div class="info-row">
                    <div class="info-label">Status:</div>
                    <div class="info-value">
                        <span class="badge badge-warning">Disconnected</span>
                    </div>
                </div>
                
                <div class="info-row">
                    <div class="info-label">Reason:</div>
                    <div class="info-value"><strong>${data.reason}</strong></div>
                </div>

                ${data.phoneNumber ? `
                <div class="info-row">
                    <div class="info-label">Account:</div>
                    <div class="info-value">${data.phoneNumber}</div>
                </div>
                ` : ''}

                <div class="info-row">
                    <div class="info-label">Disconnected At:</div>
                    <div class="info-value">${data.timestamp}</div>
                </div>

                <div class="info-row">
                    <div class="info-label">System Action:</div>
                    <div class="info-value">
                        <span class="badge badge-info">Auto-Restarting</span>
                    </div>
                </div>
            </div>

            <div style="margin-top: 24px; padding: 16px; background: #fffbeb; border-radius: 8px; border-left: 4px solid #f59e0b;">
                <p style="font-size: 14px; color: #92400e; margin: 0;">
                    <strong>🔄 Auto-Recovery:</strong> The system has automatically cleared the session and is restarting. 
                    You may need to scan the QR code again to re-authenticate.
                </p>
            </div>

            <div style="margin-top: 16px; padding: 16px; background: #fef2f2; border-radius: 8px;">
                <h3 style="color: #991b1b; font-size: 14px; font-weight: 600; margin-bottom: 8px;">Common Disconnection Causes:</h3>
                <ul style="margin: 0; padding-left: 20px; color: #6b7280; font-size: 13px;">
                    <li>WhatsApp logged out from phone</li>
                    <li>Phone lost internet connection</li>
                    <li>WhatsApp Web session limit reached</li>
                    <li>Server connection timeout</li>
                </ul>
            </div>
        </div>

        <div class="footer">
            <p><strong>WhatsApp Automation System</strong></p>
            <p>This is an automated alert about your WhatsApp connection status.</p>
            <p style="margin-top: 12px; opacity: 0.7;">
                If disconnections happen frequently, check your phone's WhatsApp settings.
            </p>
        </div>
    </div>
    `;

    return baseTemplate(content);
};

// Export template types for future expansion
export type EmailTemplateType = 'message_failure' | 'auth_failure' | 'auth_success' | 'disconnection' | 'system_alert' | 'daily_report';

/**
 * Get email template by type
 * This allows for easy addition of new templates
 */
export const getEmailTemplate = (
    type: EmailTemplateType,
    data: any
): string => {
    switch (type) {
        case 'message_failure':
            return messageFailureTemplate(data as MessageFailureData);
        case 'auth_failure':
            return authFailureTemplate(data as AuthFailureData);
        case 'auth_success':
            return authSuccessTemplate(data as AuthSuccessData);
        case 'disconnection':
            return disconnectionTemplate(data as DisconnectionData);
        // Add more templates here as needed
        // case 'system_alert':
        //     return systemAlertTemplate(data);
        // case 'daily_report':
        //     return dailyReportTemplate(data);
        default:
            throw new Error(`Unknown email template type: ${type}`);
    }
};
