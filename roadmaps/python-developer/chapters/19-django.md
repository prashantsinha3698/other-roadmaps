---
title: Django and Django REST Framework
article: When you want the whole kit, not just the parts
description: Models, the admin, views, templates, forms and a REST API with Django 6, plus how to choose between Django, FastAPI and Flask.
phase: 3
level: intermediate
minutes: 480
requires: [sql-postgresql, fastapi, web-security]
why: A large share of Python web jobs ask for Django. It also shows you the opposite philosophy to FastAPI, where the framework decides for you and has an answer for everything.
objectives:
  - "Create a project with models, migrations and an admin site"
  - "Write queries with the ORM, without falling into the N+1 trap"
  - "Offer a REST API with permissions and paging"
  - "Choose a framework for a project, and give your reasons"
outcome: You can build an internal tool with sign-in and an admin interface in a weekend.
topics: [Projects and apps, Models, Migrations, ORM, QuerySets, Admin, Views, Templates, Forms, Django REST Framework, Serializers, Permissions, Flask]
related:
  - { to: "chapter:fastapi", why: "The other approach, for comparison." }
  - { to: "project:order-service", why: "A project that you can build with either framework." }
versions: Django 6.1 and Django REST Framework 3.18
checked: 2026-12-20
exercise:
  title: A lending library for your team
  goal: "Build a small app in which people borrow and return books, with an admin for the librarian and an API for a phone app."
  steps:
    - "Create the project with `uv run django-admin startproject library .` and an app called `lending`."
    - "Define `Book` and `Loan`. A book can be lent only once at a time, so add a database constraint for it."
    - "Configure the admin: search by title, filter by status, and an action that marks loans as returned."
    - "Write a list page and a borrow form with templates. Only signed-in people can borrow."
    - "Add an API with Django REST Framework. People see only their own loans."
    - "Write tests for the constraint and for the permission."
  expected: "The librarian works only in the admin. A second person can't borrow a book that's out, not even when both click at the same moment."
  hints:
    - "`UniqueConstraint` accepts a `condition`, so it can apply only to loans that haven't been returned."
    - "Start with a custom user model. Changing it later is painful."
  checklist:
    - "The list of 100 loans takes a constant number of queries, checked with `assertNumQueries`"
    - "`python manage.py check --deploy` has no warnings that you can't explain"
    - "The API test for somebody else's loan expects a 404"
  challenge: "Add live search without a JavaScript framework, using htmx."
---

FastAPI gives you routes and validation, and you pick the rest. Django brings a database layer, migrations, sign-in, an admin site, forms, templates, security and caching, all made to fit together. The price is that you do things Django's way.

## A project in five minutes

```bash
uv init library && cd library
uv add django djangorestframework
uv run django-admin startproject config .
uv run python manage.py startapp lending
uv run python manage.py migrate
uv run python manage.py createsuperuser
uv run python manage.py runserver
```

A **project** is the whole site with its settings. An **app** is one topic inside it. Add each new app to `INSTALLED_APPS`, or Django won't see its models.

```flow LR "One request through Django"
b[Browser] -> m~[Middleware|session, CSRF]
m -> u[urls.py|which view?]
u -> v*[View|your code]
v -> o[Models|ORM]
o -> d+[Database]
v --> t[Template|HTML]
```

## Models

`startapp` has created a folder with an empty `__init__.py`, which makes it a Python package, and a few files to fill in:

```python title="lending/__init__.py"
# empty on purpose
```

```python title="lending/models.py"
from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Book(models.Model):
    title = models.CharField(max_length=200)
    isbn = models.CharField(max_length=13, unique=True)

    def __str__(self) -> str:
        return self.title


class Loan(models.Model):
    book = models.ForeignKey(Book, on_delete=models.PROTECT, related_name="loans")
    reader = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="loans")
    lent_at = models.DateTimeField(default=timezone.now)
    returned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["book"], condition=Q(returned_at=None), name="one_open_loan_per_book"),
        ]
        ordering = ["-lent_at"]
```

After each change, run `makemigrations`, **read the file**, then run `migrate`. Django keeps track of what has been applied.

`on_delete` has to be a decision. `CASCADE` deletes the loans along with the person. `PROTECT` refuses to delete a book that still has loans.

The constraint is the interesting part. A check in Python, "is this book out?", can be passed by two people at once. The database can't be fooled.

## The ORM

This script uses the two models from above. The first lines only replace a project's settings, so that it runs on its own. In a real project, you'd type the rest into `manage.py shell`, which sets everything up for you.

```python title="orm.py" run
import django
from django.conf import settings

settings.configure(INSTALLED_APPS=["django.contrib.contenttypes", "django.contrib.auth", "lending"], USE_TZ=True,
                   DATABASES={"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}})
django.setup()

from django.contrib.auth.models import User  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.db import IntegrityError, connection, transaction  # noqa: E402
from django.db.models import Count  # noqa: E402
from django.test.utils import CaptureQueriesContext  # noqa: E402
from django.utils import timezone  # noqa: E402

from lending.models import Book, Loan  # noqa: E402

call_command("migrate", run_syncdb=True, verbosity=0)

asha, ben = (User.objects.create(username=name) for name in ("asha", "ben"))
dune, emma = Book.objects.create(title="Dune", isbn="1"), Book.objects.create(title="Emma", isbn="2")
Loan.objects.create(book=dune, reader=asha, returned_at=timezone.now())
Loan.objects.create(book=dune, reader=ben)
Loan.objects.create(book=emma, reader=asha)

print(list(Loan.objects.filter(returned_at=None, book__title__startswith="D").values_list("reader__username", flat=True)))
print(list(Book.objects.annotate(times=Count("loans")).order_by("-times").values_list("title", "times")))

try:
    with transaction.atomic():
        Loan.objects.create(book=dune, reader=asha)
except IntegrityError:
    print("Dune is already out")

for loans in (Loan.objects.all(), Loan.objects.select_related("book")):
    with CaptureQueriesContext(connection) as queries:
        [loan.book.title for loan in loans]
    print(len(queries), "queries")
```
```text
['ben']
[('Dune', 2), ('Emma', 1)]
Dune is already out
4 queries
1 queries
```

- A **QuerySet** is lazy. Nothing is sent to the database until you loop over it, so you can build a query step by step.
- Two underscores follow a relation: `book__title__startswith`.
- The last lines show the N+1 problem. `select_related` joins single related objects. `prefetch_related` fetches lists of them with one more query.

Install the Django Debug Toolbar in development. It shows the queries of every page, and you'll be surprised.

## The admin

This is the reason many teams choose Django. A few lines give you a working back office:

```python title="lending/admin.py"
from django.contrib import admin
from django.utils import timezone

from .models import Book, Loan


@admin.register(Loan)
class LoanAdmin(admin.ModelAdmin):
    list_display = ["book", "reader", "lent_at", "returned_at"]
    list_filter = ["returned_at"]
    search_fields = ["book__title", "reader__username"]
    list_select_related = ["book", "reader"]
    actions = ["mark_returned"]

    @admin.action(description="Mark as returned")
    def mark_returned(self, request, queryset):
        queryset.filter(returned_at=None).update(returned_at=timezone.now())


admin.site.register(Book)
```

It's for staff whom you trust, not for customers. Move it away from `/admin/`, and protect it with a second factor.

## Views, templates and forms

```python title="lending/views.py"
from django.contrib.auth.decorators import login_required
from django.db import IntegrityError, transaction
from django.contrib import messages
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from .models import Book, Loan


def book_list(request):
    books = Book.objects.filter(title__icontains=request.GET.get("q", ""))[:50]
    return render(request, "lending/books.html", {"books": books})


@login_required
@require_POST
def borrow(request, book_id: int):
    book = get_object_or_404(Book, pk=book_id)
    try:
        with transaction.atomic():
            Loan.objects.create(book=book, reader=request.user)
    except IntegrityError:
        messages.error(request, "Someone was faster. This book is out.")
    return redirect("book-list")
```

```html title="lending/templates/lending/books.html"
{% for book in books %}
  <form method="post" action="{% url 'borrow' book.id %}">
    {% csrf_token %}
    {{ book.title }} <button>Borrow</button>
  </form>
{% empty %}
  <p>No books found.</p>
{% endfor %}
```

`{{ book.title }}` is escaped automatically, and `{% csrf_token %}` protects the form. Anything that changes data is a POST. A link that deletes something will be followed by a search engine sooner or later.

For input from people, use a `ModelForm`. It creates the fields, checks the values and shows the errors next to them.

## An API with Django REST Framework

```python title="lending/api.py"
from rest_framework import permissions, serializers, viewsets

from .models import Loan


class LoanSerializer(serializers.ModelSerializer):
    title = serializers.CharField(source="book.title", read_only=True)

    class Meta:
        model = Loan
        fields = ["id", "book", "title", "lent_at", "returned_at"]
        read_only_fields = ["lent_at", "returned_at"]


class LoanViewSet(viewsets.ModelViewSet):
    serializer_class = LoanSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Loan.objects.filter(reader=self.request.user).select_related("book")

    def perform_create(self, serializer):
        serializer.save(reader=self.request.user)
```

A router turns this class into list, detail, create, update and delete routes. The permission is in `get_queryset`: other people's loans aren't in the list that Django searches, so they give a 404 everywhere. List the fields one by one. `fields = "__all__"` publishes whatever somebody adds next year.

If you like type hints and Pydantic, look at **Django Ninja**, which gives Django the FastAPI style.

## Which framework?

| | Django | FastAPI | Flask |
|---|---|---|---|
| Comes with | Nearly everything | Validation, docs, async | Routes and templates |
| You choose | Little | Database, sign-in, layout | Everything |
| Strong at | Sites with data, back offices, content | APIs, services, AI backends | Small apps, existing projects |
| Learning | More at first, then fast | Quick start, more decisions later | Quickest start |

As a rule of thumb: people will use it through pages and an admin, so Django. Other programs will use it, so FastAPI. Someone already built it in Flask, so stay with Flask. A company may well have all three.

## Going live

`DEBUG = False`, a secret key from the environment, the right `ALLOWED_HOSTS`, PostgreSQL, and static files through WhiteNoise or a CDN. Run it with Gunicorn or another production server, since `runserver` isn't one. `python manage.py check --deploy` lists what you forgot.

## Testing it

Django's `TestCase` wraps each test in a transaction and rolls it back, so tests can't disturb each other. Its test client sends requests without a running server. Together with pytest and `pytest-django`, a permission test is three lines: create two users, sign one in with `client.force_login(asha)`, and check that `client.get("/api/loans/2/")` gives a 404 for the other one's loan. Write one of those for each kind of object. It's the test that will save you one day.

## Common mistakes

- **Starting with the default user model.** Create your own, even if it's empty, before the first migration.
- **Business rules in views.** Put them in functions or on the model, so that the admin, the API and scripts share them.
- **Relying on signals.** Code that runs invisibly on `save()` is hard to follow, and `QuerySet.update()` skips it.
- **Editing migrations that are already live.** Add a new one.

## Summary

- Django decides a lot for you, and gives you a lot in return.
- Put rules that must hold into database constraints.
- Watch the number of queries with `select_related` and `prefetch_related`.
- Filter by the signed-in person in the queryset.

## References

- [The official Django tutorial](https://docs.djangoproject.com/en/stable/intro/tutorial01/), which is worth doing from start to finish
- [Making queries](https://docs.djangoproject.com/en/stable/topics/db/queries/) and [database optimisation](https://docs.djangoproject.com/en/stable/topics/db/optimization/)
- [Django REST Framework tutorial](https://www.django-rest-framework.org/tutorial/quickstart/)
- [Deployment checklist](https://docs.djangoproject.com/en/stable/howto/deployment/checklist/)
