"""In-memory symbol table for deterministic intra-repository Python AST resolution."""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class IndexedModule:
    file_node_id: str
    module_node_id: str
    dotted_module: str
    package_parts: list[str]
    is_package_init: bool
    file_path: str
    top_level_symbols: dict[str, str] = field(default_factory=dict)  # name -> node_id
    classes_by_name: dict[str, IndexedClass] = field(default_factory=dict)


@dataclass
class IndexedClass:
    node_id: str
    name: str
    qualified_path: str
    file_path: str
    dotted_module: str
    base_names: list[str] = field(default_factory=list)
    methods: dict[str, str] = field(default_factory=dict)  # method_name -> method_node_id


class PythonSymbolIndex:
    """Stores parsed Python packages, modules, classes, functions, and methods."""

    def __init__(self) -> None:
        self.packages_by_dotted: dict[str, str] = {}
        self.modules_by_dotted: dict[str, IndexedModule] = {}
        self.module_candidates_by_dotted: dict[str, list[IndexedModule]] = {}
        self.ambiguous_dotted_modules: set[str] = set()
        self.modules_by_file: dict[str, IndexedModule] = {}
        self.classes_by_node_id: dict[str, IndexedClass] = {}

    def register_package(self, dotted_pkg: str, node_id: str) -> None:
        self.packages_by_dotted.setdefault(dotted_pkg, node_id)

    def register_module(self, module: IndexedModule) -> None:
        self.modules_by_file[module.file_path] = module
        candidates = self.module_candidates_by_dotted.setdefault(module.dotted_module, [])
        if all(existing.file_path != module.file_path for existing in candidates):
            candidates.append(module)
        if len(candidates) == 1:
            self.modules_by_dotted[module.dotted_module] = module
        else:
            self.ambiguous_dotted_modules.add(module.dotted_module)
            self.modules_by_dotted.pop(module.dotted_module, None)

    def is_module_ambiguous(self, dotted_module: str | None) -> bool:
        return bool(dotted_module and dotted_module in self.ambiguous_dotted_modules)

    def module_candidates(self, dotted_module: str) -> list[IndexedModule]:
        return list(self.module_candidates_by_dotted.get(dotted_module, ()))

    def register_class(self, module: IndexedModule, indexed_cls: IndexedClass) -> None:
        module.classes_by_name[indexed_cls.name] = indexed_cls
        module.top_level_symbols.setdefault(indexed_cls.name, indexed_cls.node_id)
        self.classes_by_node_id[indexed_cls.node_id] = indexed_cls

    def resolve_relative_module(
        self,
        current_mod: IndexedModule,
        level: int,
        module_suffix: str | None,
    ) -> str | None:
        """Compute target dotted module path from a relative import (level >= 1)."""
        if level < 1:
            return module_suffix
        pkg_parts = list(current_mod.package_parts)
        pops = level - 1
        if pops > len(pkg_parts):
            return None
        base_parts = pkg_parts[: len(pkg_parts) - pops]
        if module_suffix:
            base_parts.extend(part for part in module_suffix.split(".") if part)
        return ".".join(base_parts) if base_parts else None

    def find_class_init_or_node(self, class_node_id: str) -> str | None:
        """Return __init__ method node ID along class hierarchy if defined, else class node ID."""
        visited: set[str] = set()
        queue = [class_node_id]
        while queue:
            cid = queue.pop(0)
            if cid in visited:
                continue
            visited.add(cid)
            cls_info = self.classes_by_node_id.get(cid)
            if cls_info is None:
                continue
            if "__init__" in cls_info.methods:
                return cls_info.methods["__init__"]
            # Check local bases in same module if already resolved later via lookup
        return class_node_id

    def find_method_in_hierarchy(
        self,
        class_node_id: str,
        method_name: str,
        module_import_bindings: dict[str, dict[str, str]],
    ) -> str | None:
        """Resolve method_name on class_node_id or its intra-repo base classes (BFS)."""
        visited: set[str] = set()
        queue: list[str] = [class_node_id]

        while queue:
            current_cid = queue.pop(0)
            if current_cid in visited:
                continue
            visited.add(current_cid)

            cls_info = self.classes_by_node_id.get(current_cid)
            if cls_info is None:
                continue

            if method_name in cls_info.methods:
                return cls_info.methods[method_name]

            owner_mod = self.modules_by_file.get(cls_info.file_path)
            bindings = module_import_bindings.get(cls_info.file_path, {})
            for base_ref in cls_info.base_names:
                base_cid = self._resolve_class_ref(owner_mod, bindings, base_ref)
                if base_cid is not None:
                    queue.append(base_cid)
        return None

    def _resolve_class_ref(
        self,
        owner_mod: IndexedModule | None,
        bindings: dict[str, str],
        base_ref: str,
    ) -> str | None:
        if "." not in base_ref:
            if owner_mod and base_ref in owner_mod.classes_by_name:
                return owner_mod.classes_by_name[base_ref].node_id
            bound = bindings.get(base_ref)
            if bound and bound in self.classes_by_node_id:
                return bound
            return None

        head, attr = base_ref.split(".", 1)
        bound_target = bindings.get(head)
        if bound_target and bound_target in self.modules_by_file:
            target_mod = self.modules_by_file[bound_target]
            if attr in target_mod.classes_by_name:
                return target_mod.classes_by_name[attr].node_id
        return None
