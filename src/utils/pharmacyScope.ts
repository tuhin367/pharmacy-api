import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { HttpError } from './HttpError';

/**
 * Resolves the active pharmacy_id from a Bearer JWT token and/or explicit request params,
 * rejecting cross-pharmacy access when authenticated.
 */
export function resolvePharmacyScope(
  req: AuthenticatedRequest,
  explicitPharmacyId?: number,
  explicitStoreId?: number
): number {
  const requestedId = explicitPharmacyId ?? explicitStoreId;
  const tokenPharmacyId = req.user?.pharmacy_id ?? undefined;

  if (req.user) {
    if (!tokenPharmacyId) {
      throw new HttpError(403, 'Only pharmacy owners or staff can access pharmacy resources');
    }
    if (requestedId !== undefined && requestedId !== tokenPharmacyId) {
      throw new HttpError(
        403,
        `Forbidden: your account belongs to pharmacy_id=${tokenPharmacyId}, not pharmacy_id=${requestedId}`
      );
    }
    return tokenPharmacyId;
  }

  if (requestedId === undefined) {
    throw new HttpError(
      400,
      'pharmacy_id (or store_id) is required when not authenticated with a Pharmacy Bearer token'
    );
  }

  return requestedId;
}
