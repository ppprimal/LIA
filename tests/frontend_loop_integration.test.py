#!/usr/bin/env python3
"""Integration tests for frontend loop with Administrator/Council integration."""
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch, MagicMock, AsyncMock

# Add the tools directory to path
sys.path.insert(0, '/Users/apple/Desktop/LIA/tools')

from frontend_loop_v5 import (
    get_next_worker_model,
    get_next_reviewer_model,
    estimate_tokens,
    record_tier_usage,
    WORKER_MODEL_ROTATION,
    REVIEWER_MODEL_ROTATION,
    DAILY_REPORT,
)

def test_worker_model_rotation():
    """Test that worker models rotate through Zen/NVIDIA."""
    print("Test: Worker model rotation")
    
    # Reset rotation index
    import frontend_loop_v5 as fl
    fl.WORKER_ROTATION_INDEX = 0
    
    models = []
    for _ in range(8):  # Test 2 full rotations (4 models each)
        model = get_next_worker_model()
        models.append(model)
    
    # Check rotation pattern: Zen, NVIDIA, Zen, NVIDIA, Zen, NVIDIA, Zen, NVIDIA
    expected = [
        {"harness": "opencode", "model": "zen/phi-4"},
        {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
        {"harness": "opencode", "model": "zen/qwen2.5-coder:32b"},
        {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
        {"harness": "opencode", "model": "zen/phi-4"},
        {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
        {"harness": "opencode", "model": "zen/qwen2.5-coder:32b"},
        {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
    ]
    
    assert models == expected, f"Rotation mismatch: {models} != {expected}"
    print("  PASS: Worker models rotate correctly through Zen/NVIDIA")

def test_reviewer_model_rotation():
    """Test that reviewer models rotate through Zen (different from worker - no NVIDIA)."""
    print("Test: Reviewer model rotation")
    
    import frontend_loop_v5 as fl
    fl.REVIEWER_ROTATION_INDEX = 0
    
    models = []
    for _ in range(8):
        model = get_next_reviewer_model()
        models.append(model)
    
    expected = [
        {"harness": "opencode", "model": "zen/glm-4.5"},
        {"harness": "opencode", "model": "zen/gpt-oss:120b"},
        {"harness": "opencode", "model": "zen/nemotron-3-ultra"},
        {"harness": "opencode", "model": "zen/deepseek-r1"},
        {"harness": "opencode", "model": "zen/glm-4.5"},
        {"harness": "opencode", "model": "zen/gpt-oss:120b"},
        {"harness": "opencode", "model": "zen/nemotron-3-ultra"},
        {"harness": "opencode", "model": "zen/deepseek-r1"},
    ]
    
    assert models == expected, f"Rotation mismatch: {models} != {expected}"
    print("  PASS: Reviewer models rotate correctly through Zen only")

def test_worker_reviewer_different():
    """Test that worker and reviewer never use the same model in the same cycle."""
    print("Test: Worker and reviewer use different models")
    
    import frontend_loop_v5 as fl
    fl.WORKER_ROTATION_INDEX = 0
    fl.REVIEWER_ROTATION_INDEX = 0
    
    for cycle in range(8):
        worker = get_next_worker_model()
        reviewer = get_next_reviewer_model()
        
        # They should never be the same model
        assert worker["model"] != reviewer["model"], f"Cycle {cycle}: Both using {worker['model']}"
    
    print("  PASS: Worker and reviewer always use different models")

def test_estimate_tokens():
    """Test token estimation."""
    print("Test: Token estimation")
    
    assert estimate_tokens("") == 1
    assert estimate_tokens("a") == 1
    assert estimate_tokens("abcd") == 1  # 4 chars = 1 token
    assert estimate_tokens("abcdefgh") == 2  # 8 chars = 2 tokens
    assert estimate_tokens("x" * 100) == 25  # 100 chars = 25 tokens
    
    print("  PASS: Token estimation works correctly")

def test_record_tier_usage():
    """Test tier usage recording."""
    print("Test: Tier usage recording")
    
    with tempfile.TemporaryDirectory() as tmpdir:
        # Patch DAILY_REPORT to use temp directory
        import frontend_loop_v5 as fl
        original_daily_report = fl.DAILY_REPORT
        fl.DAILY_REPORT = Path(tmpdir) / "daily_report.jsonl"
        
        try:
            record_tier_usage(1, "worker", 100, "zen/phi-4", "opencode", {"phase": "test"})
            record_tier_usage(1, "reviewer", 200, "zen/glm-4.5", "opencode", {"phase": "test"})
            record_tier_usage(1, "council", 500, "zen/qwen2.5-coder:32b", "opencode", {"consenso": 0.8})
            record_tier_usage(1, "giudice", 300, "nemotron", "nemotron-cli", {"decisione": "approvato"})
            
            # Read back and verify
            lines = fl.DAILY_REPORT.read_text().strip().split('\n')
            assert len(lines) == 4
            
            entries = [json.loads(l) for l in lines]
            assert entries[0]["tier"] == "worker"
            assert entries[0]["tokens_stimati"] == 100
            assert entries[0]["model"] == "zen/phi-4"
            assert entries[1]["tier"] == "reviewer"
            assert entries[2]["tier"] == "council"
            assert entries[3]["tier"] == "giudice"
            assert entries[3]["model"] == "nemotron"
            
            print("  PASS: Tier usage recorded correctly with all fields")
        finally:
            fl.DAILY_REPORT = original_daily_report

def test_rotation_arrays_not_empty():
    """Test that rotation arrays have the expected models."""
    print("Test: Rotation arrays populated")
    
    assert len(WORKER_MODEL_ROTATION) == 4
    assert len(REVIEWER_MODEL_ROTATION) == 4
    
    # Check worker has Zen and NVIDIA
    worker_models = [m["model"] for m in WORKER_MODEL_ROTATION]
    assert any("zen/" in m for m in worker_models)
    assert any("nvidia/" in m for m in worker_models)
    
    # Check reviewer has ONLY Zen (no NVIDIA - mai lo stesso modello per eseguire e valutare)
    reviewer_models = [m["model"] for m in REVIEWER_MODEL_ROTATION]
    assert all("zen/" in m for m in reviewer_models)
    assert not any("nvidia/" in m for m in reviewer_models)
    
    print("  PASS: Worker has Zen+NVIDIA, Reviewer has only Zen")

def run_all_tests():
    """Run all integration tests."""
    print("=== Frontend Loop Integration Tests ===\n")
    
    test_worker_model_rotation()
    test_reviewer_model_rotation()
    test_worker_reviewer_different()
    test_estimate_tokens()
    test_record_tier_usage()
    test_rotation_arrays_not_empty()
    
    print("\n=== All Integration Tests Passed ===")

if __name__ == "__main__":
    run_all_tests()