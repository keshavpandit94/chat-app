import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  ShieldAlert,
  Users,
  MessageSquare,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Ban,
  ArrowLeft,
  Search,
  RefreshCw,
} from 'lucide-react';
import api from '../services/api.js';

export const AdminDashboardPage = () => {
  const { user } = useSelector((state) => state.auth);
  const [stats, setStats] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [reportFilter, setReportFilter] = useState('all');
  const [userSearch, setUserSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [statsRes, reportsRes, usersRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/reports', { params: { status: reportFilter } }),
        api.get('/admin/users', { params: { q: userSearch } }),
      ]);
      setStats(statsRes.data.stats);
      setReports(reportsRes.data.reports || []);
      setUsers(usersRes.data.users || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load admin dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadData();
    } else {
      setLoading(false);
    }
  }, [user?.role, reportFilter]);

  const handleReportStatus = async (reportId, status) => {
    try {
      const { data } = await api.patch(`/admin/reports/${reportId}`, { status });
      setReports((prev) => prev.map((r) => (r._id === reportId ? data.report : r)));
      toast.success(`Report marked as ${status}`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update report');
    }
  };

  const handleToggleSuspend = async (targetUser) => {
    try {
      const { data } = await api.patch(`/admin/users/${targetUser._id}/suspend`, {
        isSuspended: !targetUser.isSuspended,
      });
      setUsers((prev) => prev.map((u) => (u._id === targetUser._id ? data.user : u)));
      toast.success(data.message);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user status');
    }
  };

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen aurora-bg flex items-center justify-center p-6">
        <div className="glass-modal rounded-3xl p-8 max-w-md w-full text-center">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">Administrator Access Required</h1>
          <p className="text-sm text-slate-400 mb-6">
            Your account does not have moderation privileges.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/30 transition"
          >
            <ArrowLeft className="w-4 h-4" /> Back to PravahChat
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen aurora-bg text-slate-100 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
              title="Back to Chat"
            >
              <ArrowLeft className="w-5 h-5 text-cyan-300" />
            </Link>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-cyan-400" /> PravahChat Moderation & Operations
              </h1>
              <p className="text-xs text-slate-400">
                Safety reports, user suspension controls, and live platform metrics
              </p>
            </div>
          </div>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-sm hover:bg-cyan-500/30 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                <span>Total Users</span>
                <Users className="w-4 h-4 text-cyan-400" />
              </div>
              <p className="text-2xl font-bold text-white">{stats.totalUsers}</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                <span>Suspended</span>
                <Ban className="w-4 h-4 text-rose-400" />
              </div>
              <p className="text-2xl font-bold text-rose-300">{stats.suspendedUsers}</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                <span>Groups</span>
                <Layers className="w-4 h-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-bold text-white">{stats.totalGroups}</p>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                <span>Messages</span>
                <MessageSquare className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-white">{stats.totalMessages}</p>
            </div>
            <div className="glass-card rounded-2xl p-4 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-slate-400 text-xs mb-1">
                <span>Open Reports</span>
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              </div>
              <p className="text-2xl font-bold text-amber-300">{stats.openReports}</p>
            </div>
          </div>
        )}

        {/* Safety Reports */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">Safety Reports</h2>
            <select
              value={reportFilter}
              onChange={(e) => setReportFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-slate-200"
            >
              <option value="all">All Statuses</option>
              <option value="open">Open</option>
              <option value="reviewing">Reviewing</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </div>

          {reports.length === 0 ? (
            <div className="text-center py-8 text-slate-400 text-sm">
              No safety reports match this filter.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => (
                <div
                  key={report._id}
                  className="glass-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/20">
                        {report.targetType}
                      </span>
                      <span className="text-xs uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/20">
                        {report.status}
                      </span>
                      <span className="text-xs text-slate-400">
                        Target ID: {report.targetId}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-white">{report.reason}</p>
                    {report.details && <p className="text-xs text-slate-300">{report.details}</p>}
                    <p className="text-xs text-slate-500">
                      Reported by @{report.reporter?.username || 'unknown'} on{' '}
                      {new Date(report.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleReportStatus(report._id, 'reviewing')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500/20 text-indigo-200 text-xs hover:bg-indigo-500/30 transition"
                    >
                      Reviewing
                    </button>
                    <button
                      onClick={() => handleReportStatus(report._id, 'resolved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs hover:bg-emerald-500/30 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </button>
                    <button
                      onClick={() => handleReportStatus(report._id, 'dismissed')}
                      className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-300 text-xs hover:bg-white/10 transition"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* User Management */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">User Moderation</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadData();
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search username or email..."
                  className="pl-9 pr-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white transition"
              >
                Search
              </button>
            </form>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-slate-400">
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u._id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-white">{u.displayName}</p>
                      <p className="text-xs text-slate-400">@{u.username}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-300 text-xs">{u.email}</td>
                    <td className="py-3 pr-4">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-slate-200">
                        {u.role || 'user'}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      {u.isSuspended ? (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                          Suspended
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      {u._id !== user._id && (
                        <button
                          onClick={() => handleToggleSuspend(u)}
                          className={`px-3 py-1 rounded-lg text-xs transition ${
                            u.isSuspended
                              ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                          }`}
                        >
                          {u.isSuspended ? 'Unsuspend' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
