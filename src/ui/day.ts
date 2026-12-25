/** Local midnight of `d`, in ms. */
export const startOfDay = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Time left until just after the next local midnight. */
export const msUntilTomorrow = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - d.getTime() + 500;
