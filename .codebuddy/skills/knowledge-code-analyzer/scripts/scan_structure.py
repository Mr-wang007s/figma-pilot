#!/usr/bin/env python3
"""
代码库结构扫描工具
扫描指定目录，生成结构化的分析报告

用法:
  python3 scan_structure.py <target_directory> [--output <output_file>]
"""

import os
import sys
import json
import argparse
from collections import defaultdict
from pathlib import Path

# 默认忽略的目录
IGNORE_DIRS = {
    'node_modules', '.git', '.next', 'dist', 'build', 'out',
    '.cache', '__pycache__', '.tox', '.pytest_cache', 'coverage',
    '.codebuddy', '.vscode', '.idea', 'vendor', 'target',
}

# 默认忽略的文件
IGNORE_FILES = {
    '.DS_Store', 'Thumbs.db', '.gitignore', '.gitattributes',
}


def scan_directory(root_path: str, max_depth: int = 10) -> dict:
    """扫描目录结构"""
    root = Path(root_path).resolve()

    if not root.is_dir():
        print(f"错误: '{root_path}' 不是有效的目录", file=sys.stderr)
        sys.exit(1)

    result = {
        'root': str(root),
        'name': root.name,
        'tree': [],
        'stats': defaultdict(int),
        'files_by_type': defaultdict(list),
        'total_files': 0,
        'total_dirs': 0,
        'config_files': [],
        'entry_candidates': [],
    }

    config_patterns = {
        'package.json', 'tsconfig.json', 'tsconfig.*.json',
        '.eslintrc.*', 'eslint.config.*',
        'jest.config.*', 'vitest.config.*',
        'webpack.config.*', 'vite.config.*', 'rollup.config.*',
        'babel.config.*', '.babelrc',
        'Makefile', 'CMakeLists.txt',
        'Cargo.toml', 'go.mod', 'requirements.txt', 'pyproject.toml',
    }

    entry_patterns = {
        'index.ts', 'index.tsx', 'index.js', 'index.jsx',
        'main.ts', 'main.tsx', 'main.js', 'main.jsx',
        'app.ts', 'app.tsx', 'app.js', 'app.jsx',
        'mod.rs', 'lib.rs', 'main.rs',
        'main.go', 'main.py', '__init__.py',
    }

    for dirpath, dirnames, filenames in os.walk(root):
        # 过滤忽略的目录
        dirnames[:] = [d for d in dirnames if d not in IGNORE_DIRS and not d.startswith('.')]

        rel_dir = os.path.relpath(dirpath, root)
        depth = rel_dir.count(os.sep) if rel_dir != '.' else 0

        if depth > max_depth:
            dirnames.clear()
            continue

        result['total_dirs'] += 1

        for filename in filenames:
            if filename in IGNORE_FILES or filename.startswith('.'):
                continue

            result['total_files'] += 1
            filepath = os.path.join(dirpath, filename)
            rel_path = os.path.relpath(filepath, root)

            # 文件扩展名统计
            ext = Path(filename).suffix.lower() or '(no ext)'
            result['stats'][ext] += 1
            result['files_by_type'][ext].append(rel_path)

            # 树形结构
            result['tree'].append({
                'path': rel_path,
                'depth': depth + 1,
                'ext': ext,
            })

            # 检测配置文件
            if filename in config_patterns or any(
                filename.startswith(p.split('*')[0]) and (
                    '*' in p or filename == p
                ) for p in config_patterns
            ):
                result['config_files'].append(rel_path)

            # 检测入口文件
            if filename.lower() in entry_patterns:
                result['entry_candidates'].append(rel_path)

    return result


def format_tree(result: dict, max_items: int = 200) -> str:
    """格式化目录树输出"""
    lines = [f"📁 {result['name']}/"]

    tree_items = sorted(result['tree'], key=lambda x: x['path'])

    for i, item in enumerate(tree_items[:max_items]):
        parts = item['path'].split(os.sep)
        indent = '  ' * (len(parts) - 1)
        name = parts[-1]

        if i < len(tree_items) - 1:
            prefix = '├── '
        else:
            prefix = '└── '

        lines.append(f"{indent}{prefix}{name}")

    if len(tree_items) > max_items:
        lines.append(f"\n  ... 还有 {len(tree_items) - max_items} 个文件未显示")

    return '\n'.join(lines)


def format_stats(result: dict) -> str:
    """格式化统计信息"""
    lines = [
        "## 文件统计",
        "",
        f"- 总文件数: {result['total_files']}",
        f"- 总目录数: {result['total_dirs']}",
        "",
        "| 扩展名 | 数量 | 占比 |",
        "|--------|------|------|",
    ]

    sorted_stats = sorted(result['stats'].items(), key=lambda x: x[1], reverse=True)
    for ext, count in sorted_stats:
        pct = f"{count / result['total_files'] * 100:.1f}%" if result['total_files'] > 0 else '0%'
        lines.append(f"| {ext} | {count} | {pct} |")

    return '\n'.join(lines)


def format_report(result: dict) -> str:
    """生成完整报告"""
    sections = [
        f"# 代码库扫描报告: {result['name']}",
        "",
        format_tree(result),
        "",
        format_stats(result),
        "",
        "## 配置文件",
        "",
    ]

    if result['config_files']:
        for f in sorted(result['config_files']):
            sections.append(f"- `{f}`")
    else:
        sections.append("- (未检测到配置文件)")

    sections.extend(["", "## 入口文件候选", ""])

    if result['entry_candidates']:
        for f in sorted(result['entry_candidates']):
            sections.append(f"- `{f}`")
    else:
        sections.append("- (未检测到入口文件)")

    return '\n'.join(sections)


def main():
    parser = argparse.ArgumentParser(description='代码库结构扫描工具')
    parser.add_argument('directory', help='要扫描的目标目录')
    parser.add_argument('--output', '-o', help='输出文件路径(可选)')
    parser.add_argument('--json', action='store_true', help='输出 JSON 格式')
    parser.add_argument('--max-depth', type=int, default=10, help='最大扫描深度')

    args = parser.parse_args()

    result = scan_directory(args.directory, args.max_depth)

    if args.json:
        # JSON 输出
        output = json.dumps({
            'root': result['root'],
            'name': result['name'],
            'total_files': result['total_files'],
            'total_dirs': result['total_dirs'],
            'stats': dict(result['stats']),
            'config_files': result['config_files'],
            'entry_candidates': result['entry_candidates'],
            'files_by_type': {k: v for k, v in result['files_by_type'].items()},
        }, ensure_ascii=False, indent=2)
    else:
        output = format_report(result)

    if args.output:
        with open(args.output, 'w', encoding='utf-8') as f:
            f.write(output)
        print(f"报告已保存到: {args.output}")
    else:
        print(output)


if __name__ == '__main__':
    main()
