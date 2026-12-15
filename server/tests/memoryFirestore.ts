import crypto from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';
import type { AuthVerifier } from '../src/config/firebase.js';

type DocData = Record<string, unknown>;

export class MemoryFirestore {
  private collections = new Map<string, Map<string, DocData>>();

  private getCol(name: string): Map<string, DocData> {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map<string, DocData>();
      this.collections.set(name, col);
    }
    return col;
  }

  collection(name: string) {
    return new MemoryQuery(this, name, [], [], null);
  }

  async runTransaction<T>(fn: (tx: MemoryTransaction) => Promise<T>): Promise<T> {
    const tx = new MemoryTransaction(this);
    const result = await fn(tx);
    tx.commit();
    return result;
  }

  batch() {
    return new MemoryBatch(this);
  }

  _getDoc(col: string, id: string): DocData | undefined {
    const d = this.getCol(col).get(id);
    return d ? structuredClone(d) : undefined;
  }

  _setDoc(col: string, id: string, data: DocData, merge = false): void {
    const map = this.getCol(col);
    if (merge && map.has(id)) {
      map.set(id, { ...map.get(id)!, ...structuredClone(data) });
    } else {
      map.set(id, structuredClone(data));
    }
  }

  _updateDoc(col: string, id: string, data: DocData): void {
    const map = this.getCol(col);
    const existing = map.get(id);
    if (!existing) throw new Error(`Document ${col}/${id} does not exist`);
    map.set(id, { ...existing, ...structuredClone(data) });
  }

  _listCol(name: string): Array<{ id: string; data: DocData }> {
    return Array.from(this.getCol(name).entries()).map(([id, data]) => ({
      id,
      data: structuredClone(data),
    }));
  }

  asFirestore(): Firestore {
    return this as unknown as Firestore;
  }
}

class MemoryDocRef {
  constructor(
    private db: MemoryFirestore,
    public readonly colName: string,
    public readonly id: string
  ) {}

  async get() {
    const data = this.db._getDoc(this.colName, this.id);
    return {
      id: this.id,
      exists: data !== undefined,
      ref: this,
      data: () => data,
    };
  }

  async set(data: DocData, opts?: { merge?: boolean }) {
    this.db._setDoc(this.colName, this.id, data, Boolean(opts?.merge));
  }

  async update(data: DocData) {
    this.db._updateDoc(this.colName, this.id, data);
  }
}

class MemoryQuery {
  constructor(
    private db: MemoryFirestore,
    private colName: string,
    private filters: Array<{ field: string; op: string; value: unknown }>,
    private orders: Array<{ field: string; dir: 'asc' | 'desc' }>,
    private limitCount: number | null
  ) {}

  doc(id?: string) {
    return new MemoryDocRef(this.db, this.colName, id ?? crypto.randomUUID());
  }

  async add(data: DocData) {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }

  where(field: string, op: string, value: unknown) {
    return new MemoryQuery(
      this.db,
      this.colName,
      [...this.filters, { field, op, value }],
      this.orders,
      this.limitCount
    );
  }

  orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
    return new MemoryQuery(
      this.db,
      this.colName,
      this.filters,
      [...this.orders, { field, dir }],
      this.limitCount
    );
  }

  limit(n: number) {
    return new MemoryQuery(this.db, this.colName, this.filters, this.orders, n);
  }

  async get() {
    let docs = this.db._listCol(this.colName).filter(({ data }) =>
      this.filters.every((f) => {
        if (f.op === '==') return data[f.field] === f.value;
        return true;
      })
    );

    if (this.orders.length > 0) {
      docs.sort((a, b) => {
        for (const o of this.orders) {
          const av = a.data[o.field];
          const bv = b.data[o.field];
          const cmp =
            typeof av === 'number' && typeof bv === 'number'
              ? av - bv
              : String(av ?? '').localeCompare(String(bv ?? ''));
          if (cmp !== 0) return o.dir === 'desc' ? -cmp : cmp;
        }
        return 0;
      });
    }

    if (this.limitCount !== null) {
      docs = docs.slice(0, this.limitCount);
    }

    const mapped = docs.map(({ id, data }) => ({
      id,
      exists: true,
      ref: new MemoryDocRef(this.db, this.colName, id),
      data: () => data,
    }));

    return {
      empty: mapped.length === 0,
      docs: mapped,
    };
  }
}

class MemoryTransaction {
  private ops: Array<() => void> = [];
  constructor(private db: MemoryFirestore) {}

  async get(ref: MemoryDocRef) {
    return ref.get();
  }

  set(ref: MemoryDocRef, data: DocData, opts?: { merge?: boolean }) {
    this.ops.push(() => this.db._setDoc(ref.colName, ref.id, data, Boolean(opts?.merge)));
  }

  update(ref: MemoryDocRef, data: DocData) {
    this.ops.push(() => this.db._updateDoc(ref.colName, ref.id, data));
  }

  commit() {
    for (const op of this.ops) op();
  }
}

class MemoryBatch {
  private ops: Array<() => void> = [];
  constructor(private db: MemoryFirestore) {}

  set(ref: MemoryDocRef, data: DocData, opts?: { merge?: boolean }) {
    this.ops.push(() => this.db._setDoc(ref.colName, ref.id, data, Boolean(opts?.merge)));
  }

  update(ref: MemoryDocRef, data: DocData) {
    this.ops.push(() => this.db._updateDoc(ref.colName, ref.id, data));
  }

  async commit() {
    for (const op of this.ops) op();
  }
}

export class MemoryAuthVerifier implements AuthVerifier {
  private usersByEmail = new Map<string, { uid: string; email: string; displayName: string; disabled: boolean }>();

  async verifyIdToken(idToken: string): Promise<{ uid: string; email?: string }> {
    // Test token format: "test-token:<email>"
    if (!idToken.startsWith('test-token:')) {
      throw new Error('Invalid test Firebase token');
    }
    const email = idToken.slice('test-token:'.length).trim().toLowerCase();
    const u = this.usersByEmail.get(email);
    if (!u || u.disabled) throw new Error('User disabled or missing');
    return { uid: u.uid, email: u.email };
  }

  async createUser(props: {
    email: string;
    password: string;
    displayName: string;
    disabled?: boolean;
  }): Promise<{ uid: string }> {
    const email = props.email.trim().toLowerCase();
    const uid = `uid-${email.split('@')[0]}`;
    this.usersByEmail.set(email, {
      uid,
      email,
      displayName: props.displayName,
      disabled: Boolean(props.disabled),
    });
    return { uid };
  }

  async getUserByEmail(email: string): Promise<{ uid: string }> {
    const u = this.usersByEmail.get(email.trim().toLowerCase());
    if (!u) throw new Error('User not found');
    return { uid: u.uid };
  }

  async updateUser(
    uid: string,
    props: { displayName?: string; disabled?: boolean }
  ): Promise<unknown> {
    for (const u of this.usersByEmail.values()) {
      if (u.uid === uid) {
        if (props.displayName !== undefined) u.displayName = props.displayName;
        if (props.disabled !== undefined) u.disabled = props.disabled;
      }
    }
    return {};
  }

  async setCustomUserClaims(): Promise<void> {}
}
