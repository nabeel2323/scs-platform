import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme.dart';
import '../../l10n/app_localizations.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../router/route_permissions.dart';
import '../../services/api_service.dart';
import '../../widgets/common_widgets.dart';

/// Merchant category directory. The API currently restricts category mutations
/// to platform catalog administrators, so merchant users receive a read-only
/// view until store-scoped category ownership is implemented.
class CategoryManageScreen extends ConsumerWidget {
  const CategoryManageScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final storeAsync = ref.watch(activeStoreProvider);
    final l10n = AppLocalizations.of(context);
    final profile = ref.watch(profileProvider).valueOrNull;
    final canManageCategories = profile != null &&
        canManageMerchantCategories(profile.role ?? '', profile.perms);
    return Scaffold(
      appBar: AppBar(title: Text(l10n.categories), actions: [
        IconButton(
            tooltip: l10n.refreshCategories,
            icon: const Icon(Icons.refresh),
            onPressed: () => ref.invalidate(myStoresProvider)),
      ]),
      floatingActionButton: !canManageCategories
          ? null
          : storeAsync.maybeWhen(
              data: (store) => store == null
                  ? null
                  : FloatingActionButton.extended(
                      onPressed: () => _showDialog(context, ref, store.id, null),
                      icon: const Icon(Icons.add),
                      label: Text(l10n.newCategory),
                      backgroundColor: TaifTokens.brandPrimary,
                    ),
              orElse: () => null,
            ),
      body: storeAsync.when(
        loading: () => const LoadingSpinner(),
        error: (e, _) => EmptyState(
            title: l10n.error,
            description: ApiService.errorMessage(e),
            onAction: () => ref.invalidate(myStoresProvider)),
        data: (store) {
          if (store == null) {
            return EmptyState(
                title: l10n.noStore,
                description: l10n.noStoreRegistrationMessage,
                icon: Icons.storefront_outlined);
          }
          return _list(context, ref, store.id, canManageCategories);
        },
      ),
    );
  }

  Widget _list(
    BuildContext context,
    WidgetRef ref,
    String storeId,
    bool canManageCategories,
  ) {
    final cats = ref.watch(storeCategoriesProvider(storeId));
    return cats.when(
      loading: () => const LoadingSpinner(),
      error: (e, _) => EmptyState(
          title: AppLocalizations.of(context).error,
          description: ApiService.errorMessage(e),
          onAction: () => ref.invalidate(storeCategoriesProvider(storeId))),
      data: (list) => list.isEmpty
          ? EmptyState(
              title: AppLocalizations.of(context).noCategoriesYet,
              description: canManageCategories
                  ? AppLocalizations.of(context).tapNewCategoryToCreate
                  : AppLocalizations.of(context).categoriesManagedByAdmins,
              icon: Icons.category_outlined)
          : ListView.builder(
              padding: const EdgeInsets.all(12),
              itemCount: list.length,
              itemBuilder: (_, i) {
                final c = list[i];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: const Icon(Icons.category, color: TaifTokens.warn),
                    title: Text(c.name,
                        style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: c.nameAr != null && c.nameAr!.isNotEmpty
                        ? Text(c.nameAr!)
                        : null,
                    trailing: canManageCategories
                        ? Row(mainAxisSize: MainAxisSize.min, children: [
                            IconButton(
                                icon: const Icon(Icons.edit_outlined,
                                    color: TaifTokens.brandPrimary),
                                onPressed: () =>
                                    _showDialog(context, ref, storeId, c)),
                            IconButton(
                                icon: const Icon(Icons.delete_outline,
                                    color: TaifTokens.err),
                                onPressed: () =>
                                    _confirmDelete(context, ref, storeId, c)),
                          ])
                        : null,
                  ),
                );
              },
            ),
    );
  }

  Future<void> _showDialog(BuildContext context, WidgetRef ref, String storeId,
      Category? existing) async {
    final l10n = AppLocalizations.of(context);
    final nameCtrl = TextEditingController(text: existing?.name ?? '');
    final nameArCtrl = TextEditingController(text: existing?.nameAr ?? '');
    final descCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(existing == null ? l10n.newCategory : l10n.editCategory),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
                controller: nameCtrl,
                decoration: InputDecoration(
                  labelText: l10n.categoryNameRequired,
                  border: const OutlineInputBorder(),
                )),
            const SizedBox(height: 12),
            TextField(
                controller: nameArCtrl,
                decoration: InputDecoration(
                  labelText: l10n.categoryNameArabic,
                  border: const OutlineInputBorder(),
                )),
            const SizedBox(height: 12),
            TextField(
                controller: descCtrl,
                maxLines: 2,
                decoration: InputDecoration(
                  labelText: l10n.categoryDescription,
                  alignLabelWithHint: true,
                  border: const OutlineInputBorder(),
                )),
          ]),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: Text(existing == null ? l10n.createCategory : l10n.save)),
        ],
      ),
    );
    if (ok == true && nameCtrl.text.trim().isNotEmpty) {
      final api = ref.read(apiServiceProvider);
      try {
        if (existing == null) {
          await api.createCategory(
            name: nameCtrl.text.trim(),
            nameAr:
                nameArCtrl.text.trim().isEmpty ? null : nameArCtrl.text.trim(),
            description:
                descCtrl.text.trim().isEmpty ? null : descCtrl.text.trim(),
            storeId: storeId,
          );
        } else {
          await api.updateCategory(
            existing.id,
            name: nameCtrl.text.trim(),
            nameAr:
                nameArCtrl.text.trim().isEmpty ? null : nameArCtrl.text.trim(),
            description:
                descCtrl.text.trim().isEmpty ? null : descCtrl.text.trim(),
          );
        }
        ref.invalidate(storeCategoriesProvider(storeId));
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                existing == null ? l10n.categoryCreated : l10n.categoryUpdated,
              ),
              backgroundColor: TaifTokens.ok,
            ),
          );
        }
      } catch (e) {
        if (context.mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(l10n.categoryActionFailed(e.toString()))),
          );
        }
      }
    }
    for (final c in [nameCtrl, nameArCtrl, descCtrl]) {
      c.dispose();
    }
  }

  Future<void> _confirmDelete(
      BuildContext context, WidgetRef ref, String storeId, Category c) async {
    final l10n = AppLocalizations.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.deleteCategory),
        content: Text(l10n.deleteCategoryConfirmation(c.name)),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.err),
              child: Text(l10n.delete)),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiServiceProvider).deleteCategory(c.id);
      ref.invalidate(storeCategoriesProvider(storeId));
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(l10n.categoryDeleted),
            backgroundColor: TaifTokens.ok,
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(l10n.categoryActionFailed(e.toString()))));
      }
    }
  }
}
