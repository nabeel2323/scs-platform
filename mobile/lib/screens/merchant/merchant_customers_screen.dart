import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme.dart';
import '../../l10n/app_localizations.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../services/api_service.dart';
import '../../widgets/common_widgets.dart';

/// Merchant customers — buyers who have ordered from the store, with revenue
/// and order-count stats. Mirrors the web /merchant/customers page.
class MerchantCustomersScreen extends ConsumerStatefulWidget {
  const MerchantCustomersScreen({super.key});
  @override
  ConsumerState<MerchantCustomersScreen> createState() =>
      _MerchantCustomersScreenState();
}

class _MerchantCustomersScreenState
    extends ConsumerState<MerchantCustomersScreen> {
  String _search = '';
  String _sortBy = 'recent';

  Future<void> _refreshCustomers() async {
    try {
      await ref.refresh(merchantCustomersProvider.future).then<void>((_) {});
    } catch (_) {
      // Keep the last successful customer list and show the provider error.
    }
  }

  @override
  Widget build(BuildContext context) {
    final customers = ref.watch(merchantCustomersProvider);
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.customers),
        actions: [
          IconButton(
            tooltip: l10n.refreshCustomers,
            icon: const Icon(Icons.refresh),
            onPressed: _refreshCustomers,
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    onChanged: (v) => setState(() => _search = v),
                    decoration: InputDecoration(
                      hintText: l10n.searchCustomersHint,
                      prefixIcon: Icon(Icons.search),
                      isDense: true,
                      border: OutlineInputBorder(),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                DropdownButton<String>(
                  value: _sortBy,
                  underline: const SizedBox.shrink(),
                  items: [
                    DropdownMenuItem(value: 'recent', child: Text(l10n.customerSortRecent)),
                    DropdownMenuItem(value: 'total', child: Text(l10n.customerSortTopSpent)),
                    DropdownMenuItem(value: 'orders', child: Text(l10n.customerSortMostOrders)),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _sortBy = v);
                  },
                ),
              ],
            ),
          ),
          Expanded(
            child: customers.when(
              skipLoadingOnRefresh: true,
              skipLoadingOnReload: true,
              skipError: true,
              loading: () => const LoadingSpinner(),
              error: (e, _) => EmptyState(
                title: l10n.couldNotLoadCustomers,
                description: ApiService.errorMessage(e),
                actionLabel: l10n.retryCustomers,
                onAction: () => ref.invalidate(merchantCustomersProvider),
              ),
              data: (list) {
                final filtered = _applyFilter(list);
                final emptyState = EmptyState(
                  title: _search.isEmpty
                      ? l10n.noCustomersYet
                      : l10n.noCustomersMatchSearch,
                  description: _search.isEmpty
                      ? l10n.customersAppearAfterOrder
                      : l10n.tryDifferentCustomerSearch,
                  icon: Icons.people_outline,
                );
                final customerList = filtered.isEmpty
                    ? ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        children: [
                          SizedBox(height: 260, child: emptyState),
                        ],
                      )
                    : ListView(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        children: [
                          _statsGrid(filtered, l10n),
                          const SizedBox(height: 16),
                          ...filtered.map((customer) => _customerCard(customer, l10n)),
                        ],
                      );
                final content = RefreshIndicator(
                  onRefresh: _refreshCustomers,
                  child: customerList,
                );

                if (!customers.isRefreshing && !customers.hasError) {
                  return content;
                }

                return Column(
                  children: [
                    if (customers.isRefreshing)
                      Padding(
                        padding: EdgeInsets.all(8),
                        child: Text(
                          l10n.refreshingCustomers,
                          style: TextStyle(
                            fontSize: 12,
                            color: TaifTokens.muted,
                          ),
                        ),
                      ),
                    if (customers.hasError)
                      ErrorBanner(
                        message:
                            l10n.customersRefreshFailed(ApiService.errorMessage(customers.error!)),
                        onRetry: () => ref.invalidate(merchantCustomersProvider),
                      ),
                    Expanded(child: content),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }

  List<CustomerSummary> _applyFilter(List<CustomerSummary> list) {
    final filtered = list.where((c) {
      if (_search.trim().isEmpty) return true;
      final q = _search.trim().toLowerCase();
      return (c.buyerName?.toLowerCase().contains(q) ?? false) ||
          (c.buyerPhone?.contains(_search.trim()) ?? false) ||
          (c.buyerEmail?.toLowerCase().contains(q) ?? false);
    }).toList();
    filtered.sort((a, b) {
      switch (_sortBy) {
        case 'total':
          return b.totalSpentMinor.compareTo(a.totalSpentMinor);
        case 'orders':
          return b.orderCount.compareTo(a.orderCount);
        default:
          final at =
              DateTime.tryParse(a.lastOrderAt ?? '')?.millisecondsSinceEpoch ??
                  0;
          final bt =
              DateTime.tryParse(b.lastOrderAt ?? '')?.millisecondsSinceEpoch ??
                  0;
          return bt.compareTo(at);
      }
    });
    return filtered;
  }

  Widget _statsGrid(List<CustomerSummary> list, AppLocalizations l10n) {
    final revenue = list.fold<int>(0, (s, c) => s + c.totalSpentMinor);
    final orders = list.fold<int>(0, (s, c) => s + c.orderCount);
    final avg = orders > 0 ? (revenue / orders).round() : 0;
    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 1.6,
      children: [
        _statCard(l10n.customers, '${list.length}'),
        _statCard(l10n.revenue, formatMinor(revenue)),
        _statCard(l10n.orders, '$orders'),
        _statCard(l10n.customerAverageOrder, formatMinor(avg)),
      ],
    );
  }

  Widget _statCard(String label, String value) => Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
          color: TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
          border: Border.all(color: TaifTokens.line)),
      child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(label.toUpperCase(),
                style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: TaifTokens.muted,
                    letterSpacing: 0.4)),
            const SizedBox(height: 6),
            Text(value,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style:
                    const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
          ]));

  Widget _customerCard(CustomerSummary c, AppLocalizations l10n) {
    final avg =
        c.orderCount > 0 ? (c.totalSpentMinor / c.orderCount).round() : 0;
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: CircleAvatar(
            backgroundColor: TaifTokens.brandPrimary.withValues(alpha: 0.15),
            child: Text(
                (c.buyerName?.isNotEmpty ?? false)
                    ? c.buyerName!.substring(0, 1).toUpperCase()
                    : '?',
                style: const TextStyle(color: TaifTokens.brandPrimary))),
        title: Text(c.buyerName ?? l10n.unknownCustomer,
            style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(
            l10n.customerSummary(c.buyerPhone ?? '—', c.orderCount, _fmtDate(c.lastOrderAt))),
        trailing: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(formatMinor(c.totalSpentMinor),
                  style: const TextStyle(
                      fontWeight: FontWeight.w700, color: TaifTokens.ok)),
              Text(l10n.customerAverageAmount(formatMinor(avg)),
                  style:
                      const TextStyle(fontSize: 11, color: TaifTokens.muted)),
            ]),
      ),
    );
  }

  String _fmtDate(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    final d = DateTime.tryParse(iso);
    if (d == null) return iso.length >= 10 ? iso.substring(0, 10) : iso;
    return '${d.year.toString().padLeft(4, '0')}-'
        '${d.month.toString().padLeft(2, '0')}-'
        '${d.day.toString().padLeft(2, '0')}';
  }
}
