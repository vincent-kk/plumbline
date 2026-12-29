/** Gives the host name of `name:port`; an IPv6 address keeps its brackets. */
export const hostName = (host: string): string => host.replace(/:\d+$/, '');
