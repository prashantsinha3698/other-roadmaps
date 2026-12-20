---
title: Machine learning with scikit-learn and PyTorch
article: Programs that learn from examples, and how to tell whether they did
description: Train, test and judge models with scikit-learn, avoid data leaks, read the right metrics, build a small neural network in PyTorch and put it behind an API.
phase: 7
level: advanced
minutes: 900
requires: [numpy-pandas, fastapi]
why: As a Python developer you'll use models, put them behind APIs or work with people who train them. You need to know when one can be trusted, and that's more about honest testing than about maths.
objectives:
  - "Recognise which problems suit machine learning, and which don't"
  - "Build a pipeline that can't cheat"
  - "Choose a metric that fits the cost of a mistake"
  - "Train a small neural network, and explain each line of the loop"
  - "Serve a model, and notice when it gets worse"
outcome: You can train a model on a table, say honestly how good it is, and put it into an app.
topics: [Supervised learning, Features, Train and test split, Data leakage, Pipelines, Cross-validation, Precision and recall, Random forests, Gradient boosting, Clustering, PyTorch, Tensors, Training loop, Fine-tuning, Model serving, MLOps]
related:
  - { to: "chapter:numpy-pandas", why: "Most of the work is preparing the table." }
  - { to: "chapter:rag", why: "Language models with your own data, without training anything." }
versions: scikit-learn 1.10 and PyTorch 2.16
checked: 2026-12-20
exercise:
  title: Beat the simple rule
  goal: "Train a model on a public table, compare it with a simple rule, and write down honestly whether it's worth using."
  steps:
    - "Choose a table with a clear target column, such as “will the customer leave?” from OpenML or Kaggle."
    - "Set 20% aside and don't look at it until the end."
    - "Write the simplest rule you can think of, and measure it. That's the number to beat."
    - "Build a pipeline, and compare a linear model with gradient boosting, using cross-validation."
    - "Look at 20 wrong predictions, one by one. What do they have in common?"
    - "Measure once on the data you set aside. Then put the model behind a FastAPI route."
  expected: "A short report with three numbers: the rule, the model in cross-validation, and the model on unseen data. The last two are close together."
  hints:
    - "If the result is nearly perfect, look for a column that wouldn't be known at the time of the prediction."
    - "With rare events, accuracy says nothing. Use precision and recall."
  checklist:
    - "All the preparation is inside the pipeline"
    - "The test data was used exactly once"
    - "You can say what a wrong “yes” and a wrong “no” cost"
    - "The report names a group of people or cases for whom the model works badly"
  challenge: "Track your experiments with MLflow, and retrain the model with one command."
---

## When it fits

In normal programming, you write the rules. In **machine learning**, you give examples with the right answers, and a program finds the rules.

It's useful when the rules are hard to write down, when there are many examples, and when a wrong answer now and then is acceptable. It's the wrong tool when a formula exists, when you have 40 examples, or when every decision needs an exact reason.

| Kind | Question | Example |
|---|---|---|
| Classification | Which group? | Spam or not |
| Regression | How much? | The price of a flat |
| Clustering | What belongs together? | Groups of customers |
| Forecasting | What comes next? | Sales next week |

The input columns are called **features**, and the answer is the **target**.

## A first model

```python title="first_model.py" run
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

rng = np.random.default_rng(0)
n = 3000
customers = pd.DataFrame({
    "months": rng.integers(1, 60, n),
    "support_calls": rng.poisson(1.5, n),
    "plan": rng.choice(["basic", "plus", "pro"], n, p=[0.5, 0.3, 0.2]),
})
chance = 1 / (1 + np.exp(2.2 + 0.05 * customers["months"] - 0.9 * customers["support_calls"] - 0.8 * (customers["plan"] == "basic")))
customers["left"] = rng.random(n) < chance                           # made-up data with a known pattern

X, y = customers.drop(columns="left"), customers["left"]
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=0)

prepare = ColumnTransformer([
    ("numbers", StandardScaler(), ["months", "support_calls"]),
    ("words", OneHotEncoder(handle_unknown="ignore", sparse_output=False), ["plan"]),
])
models = {
    "always no": DummyClassifier(),
    "linear": make_pipeline(prepare, LogisticRegression()),
    "boosting": make_pipeline(prepare, HistGradientBoostingClassifier(random_state=0)),
}
print(f"{y.mean():.0%} of the customers leave")
for name, model in models.items():
    accuracy = cross_val_score(model, X_train, y_train, cv=5).mean()
    ranking = cross_val_score(model, X_train, y_train, cv=5, scoring="average_precision").mean()
    print(f"{name:10} accuracy {accuracy:.2f}  average precision {ranking:.2f}")

best = models["linear"].fit(X_train, y_train)                        # chosen without looking at the test data
report = classification_report(y_test, best.predict(X_test), output_dict=True)["True"]
print(f"on unseen customers: precision {report['precision']:.2f}, recall {report['recall']:.2f}")
```
```text
18% of the customers leave
always no  accuracy 0.82  average precision 0.18
linear     accuracy 0.85  average precision 0.59
boosting   accuracy 0.83  average precision 0.50
on unseen customers: precision 0.70, recall 0.40
```

Look at the first line of results. A "model" that always says "nobody leaves" has a high accuracy and is completely useless. And here the plain linear model is at least as good as the more powerful one. That happens often, so always start with the simple one.

## Don't cheat by accident

The purpose of the test data is to play the future. Once you've made a decision with it, it no longer does.

- **Split first**, then look at the data, fill the gaps and scale.
- **Cross-validation** divides the training data into five parts and tests on each in turn. Use it for all your comparisons.
- Touch the **test data once**, at the very end.

**Data leakage** means that the model sees something it won't have later. It's the most common reason for wonderful results that collapse in production. Three typical forms:

1. A column that comes into being only afterwards, such as "date of cancellation".
2. Preparation across all the rows, for example scaling with the mean of the test data. A `Pipeline` prevents it, because it learns everything from the training part only.
3. The same person, or the same day, in both parts. With data over time, train on the past and test on what came after (`TimeSeriesSplit`).

## Which number counts?

```text
                     model says yes     model says no
really yes           hit                missed
really no            false alarm        correct
```

- **Precision:** how many of the alarms are right?
- **Recall:** how many of the real cases were found?

One goes up when the other goes down, and you choose where to stand by moving the threshold. For a spam filter, a false alarm is worse, because a real email is lost. For a medical screening, a missed case is worse. **Whoever bears the consequences has to help decide.** The default threshold of 0.5 is nobody's decision.

For numbers, the mean absolute error is easiest to explain: "we're wrong by 12,000 euros on average".

## Which model?

- **Linear and logistic regression:** quick, easy to explain, and a good start.
- **Gradient boosting** (`HistGradientBoosting`, XGBoost, LightGBM): usually the best for tables, and needs little preparation.
- **Random forest:** a solid choice without much tuning.
- **Neural networks:** for images, sound and language. They're seldom better for tables.

**Overfitting** means that the model learns the examples by heart. You recognise it when it's far better on the training data than in cross-validation. More data, a simpler model or fewer features help.

Better data nearly always helps more than a better model. Spend your time on wrong labels and useful features first.

## Neural networks with PyTorch

A neural network is a chain of simple calculations with adjustable numbers, the **weights**. Training means: predict, measure the error, work out which direction each weight must move, take a small step. Repeat that.

```python title="network.py" run
import torch
from torch import nn

torch.manual_seed(0)
points = torch.rand(1000, 2) * 2 - 1
inside = (points.norm(dim=1) < 0.7).float().unsqueeze(1)             # 1 inside a circle, 0 outside
train_x, test_x, train_y, test_y = points[:800], points[800:], inside[:800], inside[800:]


class Net(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.layers = nn.Sequential(nn.Linear(2, 16), nn.ReLU(), nn.Linear(16, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.layers(x)


net = Net()
loss_of = nn.BCEWithLogitsLoss()
optimizer = torch.optim.AdamW(net.parameters(), lr=0.01)
losses = []

for epoch in range(60):                                              # an epoch: once through all the data
    for batch in torch.randperm(800).split(64):
        loss = loss_of(net(train_x[batch]), train_y[batch])          # 1. predict and measure
        optimizer.zero_grad()                                        # 2. forget the last step
        loss.backward()                                              # 3. which way should each weight move?
        optimizer.step()                                             # 4. move a little
    losses.append(loss.item())

net.eval()
with torch.no_grad():
    accuracy = ((net(test_x) > 0) == test_y.bool()).float().mean().item()
print("weights:", sum(p.numel() for p in net.parameters()))
print("loss went down:", losses[-1] < losses[0] / 2, "| above 95% on new points:", accuracy > 0.95)
```
```text
weights: 337
loss went down: True | above 95% on new points: True
```

Those four lines in the loop are the same for a model with two layers and for one with billions of weights. What changes is the data, the size and the hardware. A straight line could never separate the inside of a circle from the outside. The `ReLU` steps between the layers make the bend possible.

A **tensor** is an array like in NumPy that can live on a graphics card and knows how to calculate its gradients. With `.to("cuda")` (or `"mps"` on a Mac) you move the model and the data there.

### You rarely start from zero

For images, text and sound, take a model that has already been trained, from **Hugging Face** or `torchvision`, and continue its training with a few hundred of your own examples. This is **fine-tuning**. Before that, check whether a ready-made model or an API already solves the task. And check the licence.

## Into production

```python title="serve.py" run
import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from sklearn.linear_model import LogisticRegression

train = pd.DataFrame({"months": [2, 40, 3, 50, 5, 30], "support_calls": [5, 0, 4, 1, 6, 1]})
joblib.dump({"model": LogisticRegression().fit(train, [1, 0, 1, 0, 1, 0]), "version": "2026-12-20"}, "model.joblib")

saved = joblib.load("model.joblib")                                  # once, at the start
app = FastAPI()


class Customer(BaseModel):
    months: int = Field(ge=0, le=600)
    support_calls: int = Field(ge=0, le=500)


@app.post("/risk")
def risk(customer: Customer) -> dict:                                # def, not async: this is calculation
    chance = saved["model"].predict_proba(pd.DataFrame([customer.model_dump()]))[0, 1]
    return {"risk": round(float(chance), 2), "model": saved["version"]}


answer = TestClient(app).post("/risk", json={"months": 3, "support_calls": 5}).json()
print(answer["risk"] > 0.5, answer["model"])
```
```text
True 2026-12-20
```

> [!WARNING]
> `joblib` and `pickle` files can run any code when they're loaded. Open only what you made yourself. For models from other people, use formats such as **safetensors** or **ONNX**.

Save the whole pipeline, with its preparation, along with the versions of the libraries. A different version of scikit-learn may load the file and calculate something else.

**Models get worse, without an error.** The world changes: prices rise, customers behave differently. That's **drift**. Record the inputs and predictions, compare their distribution with the training data, and check the quality as soon as the real answers are known. The field that looks after all this, with experiment tracking (MLflow), versioned data and automatic retraining, is called **MLOps**.

## Responsibility

A model repeats what's in its data, including unfairness. If women were seldom hired in the past, it learns that. So measure the quality separately for different groups, keep a person involved in decisions about people, and find out the rules. In the EU, the AI Act sets strict conditions for systems used in hiring, lending or education.

## How much maths?

To use models well: averages, probability, and the idea of a slope. To develop new ones: linear algebra, calculus and statistics. Begin with the practical side. The maths is much easier to learn once you know what it's for.

## Common mistakes

- **No simple rule as a comparison.** 94% sounds great until "always no" gets 95%.
- **Training for weeks on bad labels.** Look at 100 examples by hand first.
- **Choosing the model that did best on the test data.** It was lucky, in part. Choose by cross-validation.
- **A notebook as the final product.** Training has to be a script that anybody can run again.

## Summary

- Split first, use pipelines, look at the test data once.
- Compare with a simple rule, and choose the metric by what a mistake costs.
- Boosting for tables, pretrained networks for images and text.
- A model in production needs watching, because it fails quietly.

## References

- [scikit-learn user guide](https://scikit-learn.org/stable/user_guide.html), especially [common pitfalls](https://scikit-learn.org/stable/common_pitfalls.html)
- [Learn PyTorch: the basics](https://docs.pytorch.org/tutorials/beginner/basics/intro.html)
- [Google: Rules of Machine Learning](https://developers.google.com/machine-learning/guides/rules-of-ml)
- [Hugging Face course](https://huggingface.co/learn), free
