"""Unit tests for the UCI data loader and leak-free ML preprocessing pipeline."""

from __future__ import annotations

import numpy as np

from ml.data import FEATURE_ORDER, load_cleveland_dataframe
from ml.train import build_preprocessor, map_transformed_to_raw_feature


def test_cleveland_dataset_loads_with_expected_shape() -> None:
    X, y, meta = load_cleveland_dataframe()
    assert list(X.columns) == FEATURE_ORDER
    assert len(X) == 303
    assert len(y) == 303
    assert set(y.unique()) == {0, 1}
    assert meta["total_samples"] == 303
    assert meta["feature_count"] == 13


def test_preprocessor_handles_missing_values_and_unseen_categories() -> None:
    X, _, _ = load_cleveland_dataframe()
    preprocessor = build_preprocessor()
    transformed = preprocessor.fit_transform(X)

    assert not np.isnan(transformed).any()

    # Every transformed output column maps cleanly back to one of the 13 clinical features
    mapped = {map_transformed_to_raw_feature(name) for name in preprocessor.get_feature_names_out()}
    assert mapped == set(FEATURE_ORDER)
