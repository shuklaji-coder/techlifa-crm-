import { NextFunction, Request, Response } from 'express';
import { getFirebaseAuth, getFirestoreDb } from '../config/firebase.js';
import { AppError } from '../utils/errors.js';

export type UserRole = 'SUPER_ADMIN' | 'EMPLOYEE';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  designation: string;
  canAccessContentTasks: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Firebase ID token is required'));
    return;
  }

  const idToken = header.slice('Bearer '.length).trim();

  let auth;
  let db;
  try {
    auth = getFirebaseAuth();
    db = getFirestoreDb();
  } catch (initErr) {
    console.error('Firebase Admin init failed:', initErr);
    next(
      new AppError(
        503,
        'FIREBASE_ADMIN_NOT_CONFIGURED',
        initErr instanceof Error
          ? initErr.message
          : 'Firebase Admin credentials are not configured on server'
      )
    );
    return;
  }

  try {
    const decoded = await auth.verifyIdToken(idToken);

    let userSnap = await db.collection('users').doc(decoded.uid).get();

    // Fallback lookup by normalized email if user was seeded before UID link
    if (!userSnap.exists && decoded.email) {
      const byEmail = await db
        .collection('users')
        .where('email', '==', decoded.email.trim().toLowerCase())
        .limit(1)
        .get();
      if (!byEmail.empty) {
        userSnap = byEmail.docs[0];
      }
    }

    if (!userSnap.exists) {
      next(
        new AppError(
          403,
          'USER_NOT_PROVISIONED',
          'Your Firebase account is not provisioned in Techlifa CRM'
        )
      );
      return;
    }

    const data = userSnap.data() as {
      name: string;
      email: string;
      role: UserRole;
      designation: string;
      can_access_content_tasks: boolean;
      is_active: boolean;
    };

    if (!data.is_active) {
      next(new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated by admin'));
      return;
    }

    req.user = {
      id: userSnap.id,
      name: data.name,
      email: data.email,
      role: data.role,
      designation: data.designation,
      canAccessContentTasks: Boolean(data.can_access_content_tasks),
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, 'TOKEN_INVALID', 'Invalid or expired Firebase session token'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (!roles.includes(req.user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action');
    }
    next();
  };
}
