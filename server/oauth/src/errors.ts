// OAuth errors: the MCP SDK's classes (each knows its error code and response body), plus invalid_redirect_uri (RFC 7591).

import { CustomOAuthError } from "@modelcontextprotocol/sdk/server/auth/errors.js";

export {
    OAuthError,
    InvalidRequestError,
    InvalidClientError,
    InvalidGrantError,
    UnsupportedGrantTypeError,
    UnsupportedResponseTypeError,
    InvalidScopeError,
    InvalidTargetError,
    InvalidClientMetadataError,
    TemporarilyUnavailableError,
    TooManyRequestsError,
    ServerError,
} from "@modelcontextprotocol/sdk/server/auth/errors.js";

export class InvalidRedirectUriError extends CustomOAuthError {
    constructor(message: string) {
        super("invalid_redirect_uri", message);
    }
}
