#!/usr/bin/env python3
"""
TypeScript/JavaScript 依赖关系分析工具
分析 import/export 语句，生成模块依赖图

用法:
  python3 dep_graph.py <target_directory> [--output <output_file>] [--format mermaid|text]
"""

import os
import re
import sys
import argparse
from collections import defaultdict
from pathlib import Path

# 忽略的目录
IGNORE_DIRS = {
    'node_modules', '.git', 'dist', 'build', 'out', '.next',
    '__pycache__', '.cache', 'coverage',
}

# 支持的文件扩展名
SUPPORTED_EXTENSIONS = {'.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'}

# import 语句正则
IMPORT_PATTERNS = [
    # import { foo } from './bar'
    re.compile(r"""import\s+(?:type\s+)?(?:\{[^}]*\}|[\w*]+(?:\s+as\s+\w+)?)\s+from\s+['"]([^'"]+)['"]"""),
    # import './bar'
    re.compile(r"""import\s+['"]([^'"]+)['"]"""),
    # export { foo } from './bar'
    re.compile(r"""export\s+(?:type\s+)?(?:\{[^}]*\}|\*)\s+from\s+['"]([^'"]+)['"]"""),
    # const foo = require('./bar')
    re.compile(r"""require\s*\(\s*['"]([^'"]+)['"]\s*\)"""),
    # dynamic import
    re.compile(r"""import\s*\(\s*['"]([^'"]+)['"]\s*\)"""),
]

# type-only import 检测
TYPE_IMPORT_PATTERN = re.compile(r"""import\s+type\s+""")


def is_relative_import(path: str) -> bool:
    """判断是否为相对路径导入"""
    return path.startswith('.') or path.startswith('/')


def resolve_import(source_file: str, import_path: str, root: str) -> str | None:
    """解析 import 路径为相对于 root 的路径"""
    if not is_relative_import(import_path):
        return None  # 外部依赖

    source_dir = os.path.dirname(source_file)
    resolved = os.path.normpath(os.path.join(source_dir, import_path))

    # 尝试不同的扩展名
    for ext in ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js']:
        candidate = resolved + ext
        full_path = os.path.join(root, candidate)
        if os.path.isfile(full_path):
            return candidate

    return resolved  # 即使找不到也返回，标记为未解析


def analyze_file(filepath: str, root: str) -> dict:
    """分析单个文件的导入"""
    rel_path = os.path.relpath(filepath, root)

    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
    except (UnicodeDecodeError, PermissionError):
        return {'file': rel_path, 'imports': [], 'external': []}

    imports = []
    external = []

    for line in content.split('\n'):
        line = line.strip()
        if not line or line.startswith('//'):
            continue

        is_type_only = bool(TYPE_IMPORT_PATTERN.match(line))

        for pattern in IMPORT_PATTERNS:
            matches = pattern.findall(line)
            for match in matches:
                if is_relative_import(match):
                    resolved = resolve_import(rel_path, match, root)
                    if resolved:
                        imports.append({
                            'raw': match,
                            'resolved': resolved,
                            'type_only': is_type_only,
                        })
                else:
                    # 提取包名（处理 scoped packages）
                    parts = match.split('/')
                    if match.startswith('@') and len(parts) >= 2:
                        pkg_name = '/'.join(parts[:2])
                    else:
                        pkg_name = parts[0]

                    external.append({
                        'raw': match,
                        'package': pkg_name,
                        'type_only': is_type_only,
                    })

    return {
        'file': rel_path,
        'imports': imports,
        'external': external,
    }


def scan_dependencies(root_path: str) -> dict:
    """扫描整个目录的依赖关系"""
    root = Path(root_path).resolve()

    if not root.is_dir():
        print(f"错误: '{root_path}' 不是有效的目录", file=sys.stderr)
        sys.exit(1)

    files_analysis = []
    all_external = defaultdict(int)
    dep_graph = defaultdict(set)  # source -> {target, ...}
    reverse_graph = defaultdict(set)  # target -> {source, ...}

    for dirpath, dirnames, filenames in os.walk(str(root)):
        dirnames[:] = [d for d in dirnames if d not in IGNORE_DIRS]

        for filename in filenames:
            ext = Path(filename).suffix.lower()
            if ext not in SUPPORTED_EXTENSIONS:
                continue

            filepath = os.path.join(dirpath, filename)
            analysis = analyze_file(filepath, str(root))
            files_analysis.append(analysis)

            source = analysis['file']

            for imp in analysis['imports']:
                target = imp['resolved']
                dep_graph[source].add(target)
                reverse_graph[target].add(source)

            for ext_dep in analysis['external']:
                all_external[ext_dep['package']] += 1

    # 检测循环依赖
    cycles = detect_cycles(dep_graph)

    # 计算耦合度
    coupling = calculate_coupling(dep_graph, reverse_graph)

    return {
        'root': str(root),
        'files': files_analysis,
        'dep_graph': {k: sorted(v) for k, v in dep_graph.items()},
        'reverse_graph': {k: sorted(v) for k, v in reverse_graph.items()},
        'external': dict(sorted(all_external.items(), key=lambda x: x[1], reverse=True)),
        'cycles': cycles,
        'coupling': coupling,
    }


def detect_cycles(graph: dict) -> list:
    """检测循环依赖"""
    visited = set()
    rec_stack = set()
    cycles = []

    def dfs(node, path):
        visited.add(node)
        rec_stack.add(node)
        path.append(node)

        for neighbor in graph.get(node, set()):
            if neighbor not in visited:
                dfs(neighbor, path)
            elif neighbor in rec_stack:
                # 找到循环
                cycle_start = path.index(neighbor)
                cycle = path[cycle_start:] + [neighbor]
                cycles.append(cycle)

        path.pop()
        rec_stack.discard(node)

    for node in graph:
        if node not in visited:
            dfs(node, [])

    return cycles


def calculate_coupling(dep_graph: dict, reverse_graph: dict) -> dict:
    """计算模块耦合度"""
    all_modules = set(dep_graph.keys()) | set(reverse_graph.keys())

    coupling = {}
    for module in all_modules:
        out_degree = len(dep_graph.get(module, set()))
        in_degree = len(reverse_graph.get(module, set()))
        coupling[module] = {
            'outgoing': out_degree,  # 传出依赖（此模块依赖多少其他模块）
            'incoming': in_degree,   # 传入依赖（多少模块依赖此模块）
            'total': out_degree + in_degree,
        }

    return dict(sorted(coupling.items(), key=lambda x: x[1]['total'], reverse=True))


def format_mermaid(result: dict) -> str:
    """生成 Mermaid 格式的依赖图"""
    lines = ["```mermaid", "graph LR"]

    # 为文件名创建短 ID
    all_files = set()
    for source, targets in result['dep_graph'].items():
        all_files.add(source)
        all_files.update(targets)

    file_ids = {}
    for i, f in enumerate(sorted(all_files)):
        short_name = Path(f).stem
        file_ids[f] = f"F{i}[{short_name}]"

    for source, targets in sorted(result['dep_graph'].items()):
        for target in targets:
            src_id = file_ids.get(source, source)
            tgt_id = file_ids.get(target, target)
            lines.append(f"  {src_id} --> {tgt_id}")

    lines.append("```")
    return '\n'.join(lines)


def format_text_report(result: dict) -> str:
    """生成文本格式报告"""
    lines = [
        f"# 依赖关系分析: {Path(result['root']).name}",
        "",
        "## 模块依赖图",
        "",
    ]

    for source in sorted(result['dep_graph'].keys()):
        targets = result['dep_graph'][source]
        lines.append(f"  {source}")
        for target in targets:
            lines.append(f"    → {target}")
        lines.append("")

    lines.extend(["## 外部依赖", ""])
    lines.append("| 包名 | 引用次数 |")
    lines.append("|------|----------|")
    for pkg, count in result['external'].items():
        lines.append(f"| {pkg} | {count} |")

    if result['cycles']:
        lines.extend(["", "## ⚠️ 循环依赖", ""])
        for cycle in result['cycles']:
            lines.append(f"  {'  →  '.join(cycle)}")

    lines.extend(["", "## 模块耦合度", ""])
    lines.append("| 模块 | 传出依赖 | 传入依赖 | 总耦合度 |")
    lines.append("|------|----------|----------|----------|")
    for module, scores in result['coupling'].items():
        lines.append(f"| {module} | {scores['outgoing']} | {scores['incoming']} | {scores['total']} |")

    lines.extend(["", format_mermaid(result)])

    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser(description='TS/JS 依赖关系分析工具')
    parser.add_argument('directory', help='要分析的目标目录')
    parser.add_argument('--output', '-o', help='输出文件路径(可选)')
    parser.add_argument('--format', choices=['text', 'mermaid', 'json'], default='text')

    args = parser.parse_args()

    result = scan_dependencies(args.directory)

    if args.format == 'mermaid':
        output = format_mermaid(result)
    elif args.format == 'json':
        import json
        output = json.dumps({
            'root': result['root'],
            'dep_graph': result['dep_graph'],
            'reverse_graph': result['reverse_graph'],
            'external': result['external'],
            'cycles': result['cycles'],
            'coupling': result['coupling'],
        }, ensure_ascii=False, indent=2)
    else:
        output = format_text_report(result)

    if args.output:
        with open(args.output, 'w', encoding='utf-8') as f:
            f.write(output)
        print(f"报告已保存到: {args.output}")
    else:
        print(output)


if __name__ == '__main__':
    main()
