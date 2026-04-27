export interface JwtPayload {
  userId: string;
  role: string; // In practice, we might use RoleType enum, but for JWT we store as string
  tenantId?: string;
  iat?: number;
  exp?: number;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}